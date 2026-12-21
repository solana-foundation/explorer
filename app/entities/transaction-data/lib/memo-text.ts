import type { ParsedInstruction, ParsedTransaction, PartiallyDecodedInstruction } from '@solana/web3.js';

import { fromUtf8 } from '@/app/shared/lib/bytes';

import { MEMO_PROGRAM_IDS } from './memo-name';

// eslint-disable-next-line no-restricted-syntax -- the RPC prefixes each memo with its byte length in brackets
const BYTE_LENGTH_PREFIX = /^\[(\d+)\] /;
const ENTRY_SEPARATOR = '; ';
const UNPARSEABLE_ENTRY = '(unparseable)';
// eslint-disable-next-line no-restricted-syntax -- no string method matches the Unicode control and bidi control classes
const HIDDEN_CHARACTERS = /(?![\t\n\r])[\p{Cc}\p{Bidi_Control}]/gu;

export type RpcMemo = { type: 'text'; text: string } | { type: 'notUtf8' };

export function parseRpcMemo(memo: string | null | undefined): RpcMemo[] {
    if (!memo) return [];
    return splitRpcMemo(memo).filter(entry => entry.type === 'notUtf8' || hasVisibleText(entry.text));
}

export function getTransactionMemos(transaction: ParsedTransaction): string[] {
    return transaction.message.instructions
        .flatMap(instruction => readParsedMemo(instruction) ?? [])
        .filter(hasVisibleText);
}

export function readParsedMemo(instruction: ParsedInstruction | PartiallyDecodedInstruction): string | undefined {
    if (!('parsed' in instruction) || typeof instruction.parsed !== 'string') return undefined;
    return MEMO_PROGRAM_IDS.has(instruction.programId.toBase58()) ? instruction.parsed : undefined;
}

declare const memoDisplayText: unique symbol;
export type MemoDisplayText = string & { readonly [memoDisplayText]: true };

export function toMemoDisplayText(memo: string): MemoDisplayText {
    return memo.replace(HIDDEN_CHARACTERS, '').trim() as MemoDisplayText;
}

export function memoLabel(index: number, count: number): string {
    return count > 1 ? `Memo ${index + 1}` : 'Memo';
}

function splitRpcMemo(memo: string): RpcMemo[] {
    const prefix = BYTE_LENGTH_PREFIX.exec(memo);
    if (!prefix) return [{ text: memo, type: 'text' }];
    const body = memo.slice(prefix[0].length);
    const byteLength = Number(prefix[1]);
    const entry = readEntry(body, byteLength);
    const rpcMemo = toRpcMemo(entry, byteLength);
    if (entry === body) return [rpcMemo];
    return [rpcMemo, ...splitRpcMemo(body.slice(entry.length + ENTRY_SEPARATOR.length))];
}

// An entry with the byte length of the placeholder can be memo text, so it reads as text.
function toRpcMemo(entry: string, byteLength: number): RpcMemo {
    return entry === UNPARSEABLE_ENTRY && byteLength !== fromUtf8(UNPARSEABLE_ENTRY).length
        ? { type: 'notUtf8' }
        : { text: entry, type: 'text' };
}

function readEntry(body: string, byteLength: number): string {
    const byteLengthCut = takeUtf8Bytes(body, byteLength);
    if (byteLengthCut === body) return body;
    const candidates = [UNPARSEABLE_ENTRY, byteLengthCut];
    return candidates.find(text => text !== undefined && isWholeEntry(body, text)) ?? body;
}

function takeUtf8Bytes(text: string, byteLength: number): string | undefined {
    const bytes = fromUtf8(text);
    return bytes.length < byteLength
        ? undefined
        : new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes.subarray(0, byteLength));
}

function isWholeEntry(body: string, text: string): boolean {
    if (!body.startsWith(text)) return false;
    const rest = body.slice(text.length);
    return (
        rest === '' || (rest.startsWith(ENTRY_SEPARATOR) && BYTE_LENGTH_PREFIX.test(rest.slice(ENTRY_SEPARATOR.length)))
    );
}

function hasVisibleText(memo: string): boolean {
    return toMemoDisplayText(memo) !== '';
}
