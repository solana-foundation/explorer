import { readParsedMemo } from '@entities/transaction-data';
import type { KitInstruction, ParsedInstructionInfo, ParserProgramLabel } from '@explorer/parsers';
import type { ParsedInstruction } from '@solana/web3.js';
import { parseAddMemoInstruction, SUPPORTED_MEMO_PROGRAM_ADDRESSES } from '@solana-program/memo';

export { SUPPORTED_MEMO_PROGRAM_ADDRESSES };

/** The `programLabel` of the Memo parsers. */
export const MEMO_PROGRAM_LABEL = 'spl-memo' satisfies ParserProgramLabel;

/** A memo's whole instruction data is its UTF-8 text, so the payload is the decoded string itself. */
export type MemoParsed = ParsedInstructionInfo<'memo', string>;

export function parseMemoInstruction(ix: KitInstruction): MemoParsed {
    return { info: parseAddMemoInstruction(ix).data.memo, type: 'memo' };
}

/** The RPC hands a memo over as a bare string rather than a `{ type, info }` envelope. */
export function parseMemoRpcInstruction(ix: ParsedInstruction): MemoParsed | undefined {
    const memo = readParsedMemo(ix);
    return memo === undefined ? undefined : { info: memo, type: 'memo' };
}

export function isMemoParsed(parsed: unknown): parsed is MemoParsed {
    return (
        typeof parsed === 'object' &&
        parsed !== null &&
        'type' in parsed &&
        parsed.type === 'memo' &&
        'info' in parsed &&
        typeof parsed.info === 'string'
    );
}
