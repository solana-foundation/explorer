import type { ParsedInstruction, ParsedTransaction, PartiallyDecodedInstruction } from '@solana/web3.js';

import { MEMO_PROGRAM_IDS } from './memo-name';

// eslint-disable-next-line no-restricted-syntax -- the RPC prefixes each memo with its byte length in brackets
const ENTRY_PREFIX = /^\[(\d+)\] /;
const ENTRY_SEPARATOR = '; ';
const UNPARSEABLE_ENTRY = '(unparseable)';
// eslint-disable-next-line no-restricted-syntax -- no string method matches the Unicode control and bidi control classes
const HIDDEN_CHARACTERS = /(?![\t\n\r])[\p{Cc}\p{Bidi_Control}]/gu;

export function parseRpcMemo(memo: string | null | undefined): string[] {
    if (!memo) return [];
    return splitRpcMemo(memo).filter(entry => entry !== UNPARSEABLE_ENTRY && hasVisibleText(entry));
}

export function getTransactionMemos(transaction: ParsedTransaction): string[] {
    return transaction.message.instructions.flatMap(readParsedMemo).filter(hasVisibleText);
}

declare const memoDisplayText: unique symbol;
export type MemoDisplayText = string & { readonly [memoDisplayText]: true };

export function toMemoDisplayText(memo: string): MemoDisplayText {
    return memo.replace(HIDDEN_CHARACTERS, '').trim() as MemoDisplayText;
}

export function memoLabel(index: number, count: number): string {
    return count > 1 ? `Memo ${index + 1}` : 'Memo';
}

function splitRpcMemo(memo: string): string[] {
    const prefix = ENTRY_PREFIX.exec(memo);
    if (!prefix) return [memo];
    const body = memo.slice(prefix[0].length);
    const entry = readEntry(body, Number(prefix[1]));
    if (entry === body) return [entry];
    return [entry, ...splitRpcMemo(body.slice(entry.length + ENTRY_SEPARATOR.length))];
}

function readEntry(body: string, byteLength: number): string {
    const byteLengthCut = takeUtf8Bytes(body, byteLength);
    if (byteLengthCut === body) return body;
    const candidates = [UNPARSEABLE_ENTRY, byteLengthCut];
    return candidates.find(text => text !== undefined && isWholeEntry(body, text)) ?? body;
}

function takeUtf8Bytes(text: string, byteLength: number): string | undefined {
    const bytes = new TextEncoder().encode(text);
    return bytes.length < byteLength
        ? undefined
        : new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes.subarray(0, byteLength));
}

function isWholeEntry(body: string, text: string): boolean {
    if (!body.startsWith(text)) return false;
    const rest = body.slice(text.length);
    return rest === '' || (rest.startsWith(ENTRY_SEPARATOR) && ENTRY_PREFIX.test(rest.slice(ENTRY_SEPARATOR.length)));
}

function hasVisibleText(memo: string): boolean {
    return toMemoDisplayText(memo) !== '';
}

function readParsedMemo(instruction: ParsedInstruction | PartiallyDecodedInstruction): string[] {
    if (!('parsed' in instruction) || typeof instruction.parsed !== 'string') return [];
    return MEMO_PROGRAM_IDS.has(instruction.programId.toBase58()) ? [instruction.parsed] : [];
}
