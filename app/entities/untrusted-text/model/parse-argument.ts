import { type Address, isAddress } from '@solana/kit';
import { TokenInstruction } from '@solana-program/token';

import { parseName } from './parse-name';

/** A decoded instruction argument. `text` marks free text and does not hold it, because its author is unknown. */
export type Argument =
    | { kind: 'address'; address: Address }
    | { kind: 'number'; value: string }
    | { kind: 'boolean'; value: boolean }
    | { kind: 'variant'; name: string }
    | { kind: 'list'; items: Argument[] }
    | { kind: 'record'; fields: [name: string, value: Argument][] }
    | { kind: 'empty' }
    | { kind: 'text' };

export function parseArgument(value: unknown): Argument {
    if (value === undefined || value === null) return { kind: 'empty' };
    if (typeof value === 'boolean') return { kind: 'boolean', value };
    if (typeof value === 'number' || typeof value === 'bigint') return { kind: 'number', value: String(value) };
    if (typeof value === 'string') return parseText(value);
    if (Array.isArray(value)) {
        return isByteList(value) ? { kind: 'text' } : { items: value.map(parseArgument), kind: 'list' };
    }
    if (typeof value !== 'object' || ArrayBuffer.isView(value)) return { kind: 'text' };
    return { fields: Object.entries(value).flatMap(parseField), kind: 'record' };
}

// Codama decodes an enum to an object that names the variant under this key.
const VARIANT_KEY = '__kind';
// Each list is closed, so a value from it holds no text that a sender chose.
const CLOSED_VALUES = new Map<string, readonly unknown[]>([
    ['__option', ['Some', 'None']],
    // The inspector names each instruction of a token batch by its key in this enum.
    ['type', Object.values(TokenInstruction)],
]);
// A shorter list can be a list of small numbers, and is too short to hold an instruction to a model.
const MIN_BYTE_LIST_LENGTH = 8;
// eslint-disable-next-line no-restricted-syntax -- a decimal number is the only text that passes as a number
const DECIMAL = /^-?\d+\.?\d*$/;
const MAX_DECIMAL_LENGTH = 80;

function parseText(text: string): Argument {
    if (isAddress(text)) return { address: text, kind: 'address' };
    return isDecimal(text) ? { kind: 'number', value: text } : { kind: 'text' };
}

function isDecimal(text: string): boolean {
    return text.length <= MAX_DECIMAL_LENGTH && DECIMAL.test(text);
}

function parseField([key, value]: [string, unknown]): [string, Argument][] {
    const name = isDecimal(key) ? key : parseIdentifier(key);
    if (name === undefined) return [];
    const variant = typeof value === 'string' ? parseVariant(key, value) : undefined;
    return [[name, variant === undefined ? parseArgument(value) : { kind: 'variant', name: variant }]];
}

function parseVariant(key: string, value: string): string | undefined {
    if (key === VARIANT_KEY) return parseIdentifier(value);
    return CLOSED_VALUES.get(key)?.includes(value) ? value : undefined;
}

// An IDL names a field and a variant with one word, so a space marks a sentence that its author wrote for the model.
function parseIdentifier(text: string): string | undefined {
    return text.includes(' ') ? undefined : parseName(text);
}

// A byte array can hold ASCII text, which a model can read.
function isByteList(items: readonly unknown[]): boolean {
    return (
        items.length >= MIN_BYTE_LIST_LENGTH &&
        items.every(item => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 255)
    );
}
