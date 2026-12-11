import type { SupportedCluster } from '@explorer/entity-inspector';
import {
    explainTransaction,
    type ExplainTransactionResult,
    getExplanationModel,
    getExplanationVersion,
} from '@features/transaction-explanation/server';
import { checkBotId } from 'botid/server';
import { NextResponse } from 'next/server';
import { is, literal, refine, string, type } from 'superstruct';

import { getTransactionInspector } from '@/app/mcp/dependencies';
import { NO_STORE_HEADERS } from '@/app/shared/lib/http-utils';
import { Logger } from '@/app/shared/lib/logger';
import { isSignatureValid } from '@/app/utils/tx';
import { BOT_RESPONSE } from '@/config/bot-response.mjs';

const CLUSTER: SupportedCluster = 'mainnet-beta';
const ONE_YEAR_SECONDS = 31_536_000;
const ONE_HOUR_SECONDS = 3600;

const RequestStruct = type({
    cluster: literal(CLUSTER),
    signature: refine(string(), 'signature', isSignatureValid),
});

type Params = { params: Promise<{ version: string; cluster: string; signature: string }> };

export async function GET(request: Request, props: Params): Promise<NextResponse> {
    const model = getExplanationModel();
    if (!model) return respond({ error: 'Not found' }, 404);

    const { version, ...params } = await props.params;
    if (new URL(request.url).search || !is(params, RequestStruct)) return respond({ error: 'Invalid request' }, 400);
    const { signature } = params;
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
            const maxAge = response.status === 'rejected' ? ONE_HOUR_SECONDS : ONE_YEAR_SECONDS;
            return NextResponse.json(response, {
                headers: { 'Cache-Control': `public, s-maxage=${maxAge}`, 'Vercel-Cache-Tag': signature },
            });
        }
        case 'idl-unavailable':
            return respond({ error: 'IDL fetch failed' }, 502);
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

async function isVerifiedHuman(request: Request): Promise<boolean> {
    if (!request.headers.has('x-is-human')) return false;
    try {
        const { isBot, isVerifiedBot } = await checkBotId();
        return !isBot && !isVerifiedBot;
    } catch {
        return false;
    }
}
