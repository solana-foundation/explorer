import { SignatureFromString } from '@explorer/parsers';
import { toLoggedError } from '@explorer/utils';
import {
    explainTransaction,
    type ExplainTransactionResult,
    EXPLANATION_CLUSTER,
    getExplanationModel,
    getExplanationQuery,
    getExplanationVersion,
} from '@features/transaction-explanation/server';
import { checkBotId } from 'botid/server';
import { NextResponse } from 'next/server';
import { is, literal, type } from 'superstruct';

import { getTransactionInspector } from '@/app/entity-inspector/server';
import { NO_STORE_HEADERS } from '@/app/shared/lib/http-utils';
import { Logger } from '@/app/shared/lib/logger';
import { BOT_RESPONSE } from '@/config/bot-response.mjs';

const ONE_YEAR_SECONDS = 31_536_000;
const FIFTEEN_MINUTES_SECONDS = 900;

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
    if (!(await isVerifiedHuman(request, signature))) return respond(BOT_RESPONSE.body, BOT_RESPONSE.status);

    let inspected;
    try {
        const inspectTransaction = await getTransactionInspector();
        inspected = await inspectTransaction(signature, EXPLANATION_CLUSTER.slug);
    } catch (error) {
        Logger.warn('[api:transaction-explanation] Transaction fetch failed', {
            sentry: true,
            sentryExtras: { error: toLoggedError(error), kind: 'transaction-fetch', signature },
        });
        return respond({ error: 'Transaction fetch failed' }, 502);
    }
    if (!inspected) return respond({ error: 'Transaction not found or not finalized' }, 404);

    return toResponse(await explainTransaction({ cluster: EXPLANATION_CLUSTER.id, model }, inspected), signature);
}

function toResponse(result: ExplainTransactionResult, signature: string): NextResponse {
    switch (result.kind) {
        case 'response': {
            const { response } = result;
            if (response.status === 'paused') return respond(response, 200);
            const maxAge = getMaxAge(result);
            return NextResponse.json(response, {
                headers: {
                    // The browser counts the age an answer already has in the CDN, so a shorter `max-age` would often arrive expired.
                    'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`,
                    'Vercel-Cache-Tag': signature,
                },
            });
        }
        case 'metadata-unavailable':
            return respond({ error: 'Transaction metadata is not available' }, 502);
        case 'idl-unavailable':
            return respond({ error: 'IDL fetch failed' }, 502);
        case 'timeout':
            return respond({ error: 'The model did not answer in time' }, 504);
        case 'overloaded':
            return respond({ error: 'The model provider is overloaded' }, 503);
        case 'error': {
            const cause = { ...toLoggedError(result.error), providerAnswer: result.providerAnswer };
            Logger.panic(new Error('[api:transaction-explanation] Model call failed', { cause }), {
                sentryExtras: { error: cause, signature },
            });
            return respond({ error: 'Explanation failed' }, 500);
        }
    }
}

function getMaxAge({ isDegraded, response }: Extract<ExplainTransactionResult, { kind: 'response' }>): number {
    // A later call can give a better answer, but some failures repeat on every call, and each uncached call pays for the model.
    return isDegraded || response.status === 'rejected' ? FIFTEEN_MINUTES_SECONDS : ONE_YEAR_SECONDS;
}

function respond(body: unknown, status: number): NextResponse {
    return NextResponse.json(body, { headers: NO_STORE_HEADERS, status });
}

async function isVerifiedHuman(request: Request, signature: string): Promise<boolean> {
    // `botIdMiddleware` passes a request without this header, so a script that calls the route directly stops here.
    if (!request.headers.has('x-is-human')) return false;
    try {
        const { isBot, isVerifiedBot } = await checkBotId();
        // A verified bot, such as a search crawler, would also pay for a model call.
        return !isBot && !isVerifiedBot;
    } catch (error) {
        Logger.warn('[api:transaction-explanation] BotID check failed', {
            sentry: true,
            sentryExtras: { error: toLoggedError(error), kind: 'bot-check', signature },
        });
        // `botIdMiddleware` passes a request when the check throws, but here an unverified request can cost a model call.
        return false;
    }
}
