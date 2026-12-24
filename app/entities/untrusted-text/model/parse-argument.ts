import { type Address, isAddress } from '@solana/kit';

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
    const name = isDecimal(key) ? key : parseName(key);
    if (name === undefined) return [];
    const variant = key === VARIANT_KEY && typeof value === 'string' ? parseName(value) : undefined;
    return [[name, variant === undefined ? parseArgument(value) : { kind: 'variant', name: variant }]];
}

// A byte array can hold ASCII text, which a model can read.
function isByteList(items: readonly unknown[]): boolean {
    return (
        items.length >= MIN_BYTE_LIST_LENGTH &&
        items.every(item => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 255)
    );
}
