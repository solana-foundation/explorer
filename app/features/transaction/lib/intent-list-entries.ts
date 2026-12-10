import type { InstructionFetchResult, InstructionIntentListEntry } from '@entities/instruction-intent';
import { getInstructionsFromRawTransaction, type RawTransaction } from '@entities/transaction-data';
import type { KitInstruction } from '@explorer/parsers';
import { toKitInstruction } from '@explorer/parsers/compat';
import { FetchStatus } from '@providers/cache';
import type { ParsedInstruction, ParsedTransaction, PartiallyDecodedInstruction } from '@solana/web3.js';
import { intoTransactionInstruction } from '@utils/tx';

/**
 * One entry per top-level instruction, in the order of the parsed transaction that the instruction cards render.
 * The parsed response holds only the decoded JSON of an RPC-parsed instruction, so its entry reads the raw transaction.
 * An unparsed instruction has its accounts and data in the parsed response, so its entry needs no raw transaction.
 */
export function toIntentListEntries({
    parsed,
    raw,
}: {
    parsed: ParsedTransaction;
    raw: { tx: RawTransaction | null | undefined; fetchStatus: FetchStatus | undefined };
}): InstructionIntentListEntry[] {
    const rawInstructions = raw.tx ? getInstructionsFromRawTransaction(raw.tx) : undefined;

    return parsed.message.instructions.map((instruction, index) => {
        const programId = instruction.programId.toBase58();
        const ixFetchResult =
            toFetchResultFromParsedIx(parsed, instruction) ??
            toFetchResultFromRawIx(rawInstructions?.at(index), programId, raw.fetchStatus);
        return { ixFetchResult, programId };
    });
}

/** `undefined` when the RPC parsed the instruction, so its bytes are only in the raw transaction. */
function toFetchResultFromParsedIx(
    transaction: ParsedTransaction,
    instruction: ParsedInstruction | PartiallyDecodedInstruction,
): InstructionFetchResult | undefined {
    if ('parsed' in instruction) return;
    const unparsed = intoTransactionInstruction(transaction, instruction);
    return unparsed ? { instruction: toKitInstruction(unparsed), status: 'success' } : { status: 'failed' };
}

function toFetchResultFromRawIx(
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
