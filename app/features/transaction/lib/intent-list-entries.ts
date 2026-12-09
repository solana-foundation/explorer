import type { InstructionFetchResult, InstructionIntentListEntry } from '@entities/instruction-intent';
import { getInstructionsFromRawTransaction, type RawTransaction } from '@entities/transaction-data';
import type { KitInstruction } from '@explorer/parsers';
import { FetchStatus } from '@providers/cache';

/** Rows read their instructions from the raw transaction by position, so `programIds` must be in message order. */
export function toIntentListEntries({
    programIds,
    raw,
    rawFetchStatus,
}: {
    programIds: readonly string[];
    raw: RawTransaction | null | undefined;
    rawFetchStatus: FetchStatus | undefined;
}): InstructionIntentListEntry[] {
    const rawInstructions = raw ? getInstructionsFromRawTransaction(raw) : undefined;

    return programIds.map((programId, index) => ({
        ixFetchResult: toFetchResult(rawInstructions?.at(index), programId, rawFetchStatus),
        programId,
    }));
}

function toFetchResult(
    rawInstruction: KitInstruction | undefined,
    programId: string,
    rawFetchStatus: FetchStatus | undefined,
): InstructionFetchResult {
    if (rawInstruction) {
        // The parsed and the raw responses list instructions separately, so their positions can disagree
        return rawInstruction.programAddress === programId
            ? { instruction: rawInstruction, status: 'success' }
            : { status: 'failed' };
    }
    if (rawFetchStatus === undefined || rawFetchStatus === FetchStatus.Fetching) return { status: 'loading' };
    return { status: 'failed' };
}
