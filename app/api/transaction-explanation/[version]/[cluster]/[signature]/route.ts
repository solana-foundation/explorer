import type { SupportedCluster } from '@explorer/entity-inspector';
import {
    explainTransaction,
    type ExplainTransactionResult,
    getExplanationModel,
    getExplanationVersion,
} from '@features/transaction-explanation/server';
import { checkBotId } from 'botid/server';
import { NextResponse } from 'next/server';

import { getTransactionInspector } from '@/app/mcp/dependencies';
import { NO_STORE_HEADERS } from '@/app/shared/lib/http-utils';
import { Logger } from '@/app/shared/lib/logger';
import { isSignatureValid } from '@/app/utils/tx';
import { BOT_RESPONSE } from '@/config/bot-response.mjs';

// The inspector's name for mainnet. Its type rejects a name the inspector does not know.
const CLUSTER: SupportedCluster = 'mainnet-beta';
const ONE_YEAR_SECONDS = 31_536_000;
const ONE_HOUR_SECONDS = 3600;

type Params = { params: Promise<{ version: string; cluster: string; signature: string }> };

export async function GET(request: Request, props: Params): Promise<NextResponse> {
    const model = getExplanationModel();
    if (!model) return respond({ error: 'Not found' }, 404);

    const { version, cluster, signature } = await props.params;
    if (new URL(request.url).search || cluster !== CLUSTER || !isSignatureValid(signature)) {
        return respond({ error: 'Invalid request' }, 400);
    }
    if (version !== getExplanationVersion(model)) return respond({ error: 'Outdated version' }, 410);
    if (!(await isVerifiedHuman(request))) return respond(BOT_RESPONSE.body, BOT_RESPONSE.status);

    let inspected;
    try {
        const inspectTransaction = await getTransactionInspector();
        inspected = await inspectTransaction(signature, CLUSTER);
    } catch (error) {
        Logger.warn('[api:transaction-explanation] Transaction fetch failed', { error, signature });
        return respond({ error: 'Transaction fetch failed' }, 502);
    }
    if (!inspected) return respond({ error: 'Transaction not found or not finalized' }, 404);

    return toResponse(await explainTransaction(inspected, model), signature);
}

function toResponse(result: ExplainTransactionResult, signature: string): NextResponse {
    switch (result.kind) {
        case 'response': {
            const { response } = result;
            if (response.status === 'paused') return respond(response, 200);
            // A second model call can return a valid answer, so a rejected answer leaves the cache after an hour.
            const maxAge = response.status === 'rejected' ? ONE_HOUR_SECONDS : ONE_YEAR_SECONDS;
            return NextResponse.json(response, {
                headers: { 'Cache-Control': `public, s-maxage=${maxAge}`, 'Vercel-Cache-Tag': signature },
            });
        }
        case 'timeout':
            return respond({ error: 'The model did not answer in time' }, 504);
        case 'overloaded':
            return respond({ error: 'The model provider is overloaded' }, 503);
        case 'error':
            Logger.panic(new Error('[api:transaction-explanation] Model call failed', { cause: result.error }), {
                sentryExtras: { signature },
            });
            return respond({ error: 'Explanation failed' }, 500);
    }
}

function respond(body: unknown, status: number): NextResponse {
    return NextResponse.json(body, { headers: NO_STORE_HEADERS, status });
}

// Fails closed. `checkBotId` passes a request with no challenge result outside production, so the
// route reads the header itself.
async function isVerifiedHuman(request: Request): Promise<boolean> {
    if (!request.headers.has('x-is-human')) return false;
    try {
        const { isBot, isVerifiedBot } = await checkBotId();
        return !isBot && !isVerifiedBot;
    } catch {
        return false;
    }
}
