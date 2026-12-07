import { hasEd25519Header } from '@explorer/decoder-ed25519';
import type { KitInstruction, ParsedInstructionInfo, ParserProgramLabel } from '@explorer/parsers';

import { decodeEd25519Offsets, type Ed25519SignatureOffsets } from './ed25519-decode';

/** The RPC never pre-parses the precompile, so this is a synthetic label carried through the dispatcher. */
export const ED25519_PROGRAM_LABEL = 'ed25519' satisfies ParserProgramLabel;

export type Ed25519VerifyInfo = {
    /**
     * Only the offsets table, not the bytes it names: an offset may point into another
     * instruction, and the parser sees one instruction at a time. The card follows the
     * offsets with `resolveEd25519Signatures` once it has the whole transaction.
     */
    signatures: Ed25519SignatureOffsets[];
};

export type Ed25519Parsed = ParsedInstructionInfo<'Verify', Ed25519VerifyInfo>;

export function parseEd25519Instruction(ix: KitInstruction): Ed25519Parsed | undefined {
    if (!hasEd25519Header(ix.data)) {
        return undefined;
    }
    return { info: { signatures: decodeEd25519Offsets(ix.data) }, type: 'Verify' };
}
