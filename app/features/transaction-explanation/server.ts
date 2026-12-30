import 'server-only';

import type { InspectedTransaction } from '@explorer/entity-inspector';

import { Logger } from '@/app/shared/lib/logger';
import type { ServerCluster } from '@/app/utils/cluster';
import { programLabel } from '@/app/utils/tx';

import { lookupErrorName, lookupSymbols } from './api/lookup-names';
import { generateExplanation, type ModelCallError } from './api/model-provider';
import { MAX_INPUT_BYTES } from './config';
import { isExplanationDebug } from './env';
import { reportFailure } from './lib/report-failure';
import type { CacheableResponse } from './model/explanation';
import { buildModelInput, findCustomError, getMints } from './model/model-input';
import { type Label, parseExplanation } from './model/parse-explanation';

export { EXPLANATION_CLUSTER, MODEL_TIMEOUT_MS } from './config';
export { getExplanationModel, isExplanationEnabled, isExplanationQuery } from './env';
export type { CacheableResponse } from './model/explanation';

export type ExplainTransactionResult =
    /** `isDegraded` marks a response built after a failed lookup. A later request can give a better one. */
    | { kind: 'response'; response: CacheableResponse; isDegraded: boolean }
    | { kind: 'paused' }
    | { kind: 'metadata-unavailable' }
    | { kind: 'idl-unavailable' }
    | { kind: 'overloaded' }
    | { kind: 'timeout' }
    | ModelCallError;

export async function explainTransaction(
    { cluster, model }: { cluster: ServerCluster; model: string },
    inspected: InspectedTransaction,
): Promise<ExplainTransactionResult> {
    const { signature, status } = inspected.payload.entity;
    // Without the token balances, a swap reads as a SOL payment, and that answer would be cached for a year.
    if (status === 'unknown' || !inspected.hasTokenBalances) {
        reportFailure('metadata-unavailable', { signature });
        return { kind: 'metadata-unavailable' };
    }

    const customError = findCustomError(inspected);
    const [{ symbols, isUnavailable }, errorName] = await Promise.all([
        lookupSymbols({ cluster, signature }, getMints(inspected)),
        customError && lookupErrorName({ cluster, signature }, customError),
    ]);
    if (errorName?.kind === 'unavailable') return { kind: 'idl-unavailable' };
    // Without the logs, the reason of a failure can be missing, and a later fetch can give them.
    const hasNoFailureLogs = status === 'failed' && !inspected.payload.entity.log_messages;
    if (inspected.hasIdlFailure) reportFailure('program-idl', { signature });
    if (hasNoFailureLogs) reportFailure('logs-unavailable', { signature });
    const hasUnreadableIdl = inspected.hasUnreadableIdl || errorName?.kind === 'unreadable';
    const isDegraded = inspected.hasIdlFailure || hasUnreadableIdl || isUnavailable || hasNoFailureLogs;
    const { context, input } = buildModelInput(inspected, {
        cluster,
        errorName: errorName?.kind === 'resolved' ? errorName.name : undefined,
        getLabel: (address, programName) =>
            toLabel('explorer', programLabel(address, cluster)) ??
            toLabel('program', programName) ??
            toLabel('token-list', symbols.get(address)),
        maxBytes: MAX_INPUT_BYTES,
    });
    if (input === undefined) return { isDegraded, kind: 'response', response: { status: 'too-large' } };

    const result = await generateExplanation(input, model);
    if (result.kind === 'error') return result;
    if (result.kind !== 'answer') {
        const { kind, ...details } = result;
        reportFailure(kind, { ...details, signature });
        return { kind };
    }

    const parsed = parseExplanation(result.output, context);
    if (parsed.status === 'rejected') {
        Logger.warn('[transaction-explanation] Answer rejected', {
            sentry: true,
            sentryExtras: {
                detail: parsed.detail,
                finishReason: result.finishReason,
                model,
                ...(isExplanationDebug() && toInputExtras(input)),
                path: parsed.path,
                raw: parsed.raw,
                rejectCase: parsed.rejectCase,
                signature,
            },
        });
        return { isDegraded, kind: 'response', response: { status: 'rejected' } };
    }
    return { isDegraded, kind: 'response', response: parsed };
}

// Sentry trims an extra at 16 kB, and MAX_INPUT_BYTES is over that: https://develop.sentry.dev/sdk/foundations/envelopes/event-payloads/
const MAX_EXTRA_LENGTH = 15_000;

function toInputExtras(input: string): { modelInput: string; modelInputRest: string } {
    return { modelInput: input.slice(0, MAX_EXTRA_LENGTH), modelInputRest: input.slice(MAX_EXTRA_LENGTH) };
}

function toLabel(source: Label['source'], text: string | undefined): Label | undefined {
    return text ? { source, text } : undefined;
}
