import {
    getReservedComputeUnits,
    MAX_COMPUTE_UNITS,
    readComputeUnitLimitFromInstruction,
    type ScheduleCluster,
} from '../programs/compute-budget/index.js';
import { hasTransactionConfig } from './config.js';
import { getV1ResourceLimits } from './resource-limits.js';
import type { ParsedTransaction } from './types.js';

export type RequestedComputeUnits = {
    value: number;
    /**
     * `declared`: the transaction sets the limit.
     * `calculated`: no limit is set, so the per-program reserves are summed.
     * `fallback`: a v1 transaction sets no limit, so the budget is 0.
     */
    source: 'declared' | 'fallback' | 'calculated';
};

/** v1 and v2 read the limit from the config, so they need no reserve schedule. */
export function getV1RequestedComputeUnits(transaction: Extract<ParsedTransaction, { version: 1 | 2 }>): {
    source: 'declared' | 'fallback';
    value: number;
} {
    return {
        source: transaction.config.computeUnitLimit === undefined ? 'fallback' : 'declared',
        value: getV1ResourceLimits(transaction).computeUnitLimit,
    };
}

export function getRequestedComputeUnits(
    transaction: ParsedTransaction,
    context: { cluster: ScheduleCluster; epoch: bigint | undefined },
): RequestedComputeUnits {
    if (hasTransactionConfig(transaction)) return getV1RequestedComputeUnits(transaction);

    let total = 0;
    for (const instruction of transaction.instructions) {
        const declared = readComputeUnitLimitFromInstruction(instruction);
        // An explicit limit replaces the reserves entirely, exactly as the runtime treats it.
        if (declared !== undefined) {
            return { source: 'declared', value: Math.min(declared, MAX_COMPUTE_UNITS) };
        }
        total += getReservedComputeUnits({
            cluster: context.cluster,
            epoch: context.epoch,
            programAddress: instruction.programAddress,
        });
    }

    return { source: 'calculated', value: Math.min(total, MAX_COMPUTE_UNITS) };
}
