import 'server-only';

import type { InspectedTransaction } from '@explorer/entity-inspector';

import { Logger } from '@/app/shared/lib/logger';
import type { ServerCluster } from '@/app/utils/cluster';
import { programLabelOrIdlName } from '@/app/utils/tx';

import { lookupErrorName, lookupSymbols } from './api/lookup-names';
import { generateExplanation, type ModelCallError, type ModelCallResult } from './api/model-provider';
import { STUB_MODEL } from './env';
import { reportFailure } from './lib/report-failure';
import type { ExplanationResponse } from './model/explanation';
import { buildModelInput, findCustomError, getMints } from './model/model-input';
import { parseExplanation } from './model/parse-explanation';
import { buildStubAnswer } from './model/stub-answer';

export { getExplanationModel, getExplanationQuery } from './env';
export { EXPLANATION_CLUSTER, getExplanationVersion } from './model/explanation';

const MAX_INPUT_BYTES = 24_000;

export type ExplainTransactionResult =
    /** `isDegraded` marks a response built after a failed lookup. A later request can give a better one. */
    | { kind: 'response'; response: ExplanationResponse; isDegraded: boolean }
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
    if (status === 'unknown' || !inspected.hasTokenBalances) return { kind: 'metadata-unavailable' };

    const customError = findCustomError(inspected);
    const [{ symbols, isUnavailable }, errorName] = await Promise.all([
        lookupSymbols({ cluster, signature }, getMints(inspected)),
        customError && lookupErrorName({ cluster, signature }, customError),
    ]);
    if (errorName?.kind === 'unavailable') return { kind: 'idl-unavailable' };
    const isDegraded = inspected.hasIdlFailure || isUnavailable;
    const { context, input } = buildModelInput(inspected, {
        cluster,
        errorName: errorName?.name,
        getLabel: (address, programName) =>
            programLabelOrIdlName({ address, cluster, idlName: programName }) ?? symbols.get(address),
        maxBytes: MAX_INPUT_BYTES,
    });
    if (input === undefined) return { isDegraded, kind: 'response', response: { status: 'too-large' } };

    const result: ModelCallResult =
        model === STUB_MODEL
            ? { kind: 'answer', output: buildStubAnswer(context) }
            : await generateExplanation(input, model);
    if (result.kind === 'error') return result;
    if (result.kind !== 'answer') {
        reportFailure(result.kind, { providerStatus: result.providerStatus, signature });
        return result.kind === 'paused'
            ? { isDegraded, kind: 'response', response: { status: 'paused' } }
            : { kind: result.kind };
    }

    const parsed = parseExplanation(result.output, context);
    if (parsed.status === 'rejected') {
        Logger.warn('[transaction-explanation] Answer rejected', {
            sentry: true,
            sentryExtras: {
                model,
                raw: parsed.raw,
                rejectCase: parsed.rejectCase,
                signature,
            },
        });
        return { isDegraded, kind: 'response', response: { status: 'rejected' } };
    }
    return { isDegraded, kind: 'response', response: parsed };
}
