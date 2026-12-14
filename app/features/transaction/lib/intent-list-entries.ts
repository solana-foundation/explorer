import {
    instructionFetchResultOf,
    parsedInstructionOf,
    type RawInstructions,
    rawSourceOf,
} from '@entities/instruction-card';
import type { InstructionIntentListEntry } from '@entities/instruction-intent';
import type { ParsedTransaction } from '@solana/web3.js';

import { toInstructionNodes } from './instruction-nodes';

/** One entry per top-level instruction, read by the rule of the instruction cards, so a row and its card agree. */
export function toIntentListEntries({
    parsed,
    rawInstructions,
}: {
    parsed: ParsedTransaction;
    rawInstructions: RawInstructions;
}): InstructionIntentListEntry[] {
    const nodes = toInstructionNodes(parsed, undefined);

    return parsed.message.instructions.map((instruction, index) => {
        const programId = instruction.programId.toBase58();
        const node = nodes.at(index);
        if (!node) return { ixFetchResult: { status: 'failed' }, programId };

        const rawSource = rawSourceOf(node, rawInstructions);
        return {
            ixFetchResult: instructionFetchResultOf(parsedInstructionOf(node, rawSource), rawSource.kind),
            programId,
        };
    });
}
