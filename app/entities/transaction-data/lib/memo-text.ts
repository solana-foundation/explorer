import type { ParsedInstruction, ParsedTransaction, PartiallyDecodedInstruction } from '@solana/web3.js';

import { MEMO_PROGRAM_IDS } from './memo-name';

// eslint-disable-next-line no-restricted-syntax -- the RPC prefixes each memo with its byte length in brackets
const ENTRY_PREFIX = /(?:^|; )\[\d+\] /;
const UNPARSEABLE_ENTRY = '(unparseable)';
// eslint-disable-next-line no-restricted-syntax -- a Unicode property class matches every control character
const HIDDEN_CHARACTERS = /(?![\t\n\r])[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;

export function parseRpcMemo(memo: string | null): string[] {
    if (memo === null) return [];
    return toDisplayTexts(memo.split(ENTRY_PREFIX).filter(entry => entry !== UNPARSEABLE_ENTRY));
}

export function getTransactionMemos(transaction: ParsedTransaction): string[] {
    return toDisplayTexts(transaction.message.instructions.flatMap(readParsedMemo));
}

export function memoLabel(index: number, count: number): string {
    return count > 1 ? `Memo ${index + 1}` : 'Memo';
}

function readParsedMemo(instruction: ParsedInstruction | PartiallyDecodedInstruction): string[] {
    if (!('parsed' in instruction) || typeof instruction.parsed !== 'string') return [];
    return MEMO_PROGRAM_IDS.has(instruction.programId.toBase58()) ? [instruction.parsed] : [];
}

function toDisplayTexts(texts: string[]): string[] {
    return texts.map(text => text.replace(HIDDEN_CHARACTERS, '').trim()).filter(text => text !== '');
}
