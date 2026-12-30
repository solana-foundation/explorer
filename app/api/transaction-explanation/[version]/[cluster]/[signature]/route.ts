import { SignatureFromString } from '@explorer/parsers';
import { getStackFrames, toSafeError } from '@explorer/utils';
import {
    type CacheableResponse,
    explainTransaction,
    type ExplainTransactionResult,
    EXPLANATION_CLUSTER,
    getExplanationModel,
    getExplanationQuery,
    getExplanationVersion,
} from '@features/transaction-explanation/server';
import { checkBotId } from 'botid/server';
import { after, NextResponse } from 'next/server';
import { is, literal, type } from 'superstruct';

import { getTransactionInspector } from '@/app/entity-inspector/server';
import { NO_STORE_HEADERS } from '@/app/shared/lib/http-utils';
import { Logger } from '@/app/shared/lib/logger';
import { flush } from '@/app/shared/lib/sentry';
import { BOT_RESPONSE } from '@/config/bot-response.mjs';

// Must exceed the sum of the time limits: the transaction fetch, the IDL fetches, the name lookups, and MODEL_TIMEOUT_MS.
export const maxDuration = 60;

const SENTRY_FLUSH_TIMEOUT_MS = 2000;

const ONE_YEAR_SECONDS = 31_536_000;
const FIFTEEN_MINUTES_SECONDS = 900;
// A second model call can give a valid answer, but each uncached call pays for the model. `too-large` calls no model, so
// a repeat costs only the reads, and a new input limit applies without a new version.
const MAX_AGE_SECONDS: Record<CacheableResponse['status'], number> = {
    ok: ONE_YEAR_SECONDS,
    rejected: FIFTEEN_MINUTES_SECONDS,
    'too-large': FIFTEEN_MINUTES_SECONDS,
};

const RequestStruct = type({
    cluster: literal(EXPLANATION_CLUSTER.slug),
    signature: SignatureFromString,
});

type Params = { params: Promise<{ version: string; cluster: string; signature: string }> };

export async function GET(request: Request, props: Params): Promise<NextResponse> {
    const model = getExplanationModel();
    if (!model) return respond({ error: 'Not found' }, 404);

    const { version, ...params } = await props.params;
    if (!is(params, RequestStruct)) return respond({ error: 'Invalid request' }, 400);
    const { signature } = params;
    // Any other query string would open a second cache entry for the transaction, and pay for a second model call.
    const isCurrent = version === getExplanationVersion(model) && new URL(request.url).search === getExplanationQuery();
    if (!isCurrent) return respond({ error: 'Outdated version' }, 410);
    // Vercel can freeze the function after the response, and the Sentry SDK flushes a route handler in webpack builds only.
    after(() => flush(SENTRY_FLUSH_TIMEOUT_MS));
    const caller = await verifyCaller(request, signature);
    if (caller === 'refused') return respond(BOT_RESPONSE.body, BOT_RESPONSE.status);
    if (caller === 'unverified') return respond({ error: 'The bot check is not available' }, 503);

    let inspected;
    try {
        const inspectTransaction = await getTransactionInspector();
        inspected = await inspectTransaction(signature, EXPLANATION_CLUSTER.slug);
    } catch (error) {
        if (isSourceUnavailable(error)) {
            Logger.warn('[api:transaction-explanation] Transaction fetch failed', {
                sentry: true,
                sentryExtras: { error: toSafeError(error), kind: 'transaction-fetch', signature },
            });
        } else {
            Logger.warn('[api:transaction-explanation] Transaction could not be read', {
                sentry: true,
                sentryExtras: {
                    error: toSafeError(error),
                    kind: 'transaction-read',
                    signature,
                    stack: getStackFrames(error),
                },
            });
        }
        return respond({ error: 'Transaction fetch failed' }, 502);
    }
    if (!inspected) {
        Logger.warn('[api:transaction-explanation] Transaction not found or not finalized', {
            sentry: true,
            sentryExtras: { kind: 'transaction-not-found', signature },
        });
        return respond({ error: 'Transaction not found or not finalized' }, 404);
    }

    return toResponse(await explainTransaction({ cluster: EXPLANATION_CLUSTER.id, model }, inspected), signature);
}

function toResponse(result: ExplainTransactionResult, signature: string): NextResponse {
    switch (result.kind) {
        case 'response': {
            const { isDegraded, response } = result;
            // A failed lookup can fail on every call, so a degraded response is cached for a short time and not left uncached.
            const maxAge = isDegraded ? FIFTEEN_MINUTES_SECONDS : MAX_AGE_SECONDS[response.status];
            return NextResponse.json(response, {
                headers: {
                    // The browser counts the age an answer already has in the CDN, so a shorter `max-age` would often arrive expired.
                    'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`,
                    'Vercel-Cache-Tag': signature,
                },
            });
        }
        case 'paused':
            return respond({ status: 'paused' }, 200);
        case 'metadata-unavailable':
            return respond({ error: 'Transaction metadata is not available' }, 502);
        case 'idl-unavailable':
            return respond({ error: 'IDL fetch failed' }, 502);
        case 'timeout':
            return respond({ error: 'The model did not answer in time' }, 504);
        case 'overloaded':
            return respond({ error: 'The model provider is overloaded' }, 503);
        case 'error': {
            const cause = { ...result.error, providerAnswer: result.providerAnswer };
            Logger.panic(new Error('[api:transaction-explanation] Model call failed', { cause }), {
                sentryExtras: { error: cause, signature },
            });
            return respond({ error: 'Explanation failed' }, 500);
        }
    }
}

// By name, because an import of the class loads the inspector on a disabled route.
function isSourceUnavailable(error: unknown): boolean {
    return error instanceof Error && error.name === 'SourceUnavailableError';
}

function respond(body: unknown, status: number): NextResponse {
    return NextResponse.json(body, { headers: NO_STORE_HEADERS, status });
}

/** `unverified` means that the check itself failed, so a retry can pass. */
async function verifyCaller(request: Request, signature: string): Promise<'human' | 'refused' | 'unverified'> {
    // `botIdMiddleware` passes a request without this header, so a script that calls the route directly stops here.
    if (!request.headers.has('x-is-human')) return 'refused';
    try {
        const { isBot, isVerifiedBot } = await checkBotId();
        // A verified bot, such as a search crawler, would also pay for a model call.
        return isBot || isVerifiedBot ? 'refused' : 'human';
    } catch (error) {
        Logger.warn('[api:transaction-explanation] BotID check failed', {
            sentry: true,
            sentryExtras: { error: toSafeError(error), kind: 'bot-check', signature },
        });
        // `botIdMiddleware` passes a request when the check throws, but here an unverified request can cost a model call.
        return 'unverified';
    }
}
