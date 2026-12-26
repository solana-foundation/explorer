import { isAddress } from '@solana/kit';

import type { FieldValue } from './fields';

export type InstructionArg =
    | { kind: 'leaf'; name: string; type: string; value: FieldValue }
    | { kind: 'group'; name: string; type: string; children: readonly [InstructionArg, ...InstructionArg[]] }
    | { kind: 'empty'; name: string; type: string };

export function parseCodamaArgs(data: unknown): readonly InstructionArg[] {
    if (data === undefined) {
        return [];
    }
    if (!isStruct(data)) {
        return [parseArg('data', data)];
    }
    return parseFields(data).filter(arg => arg.name !== 'discriminator');
}

const TAG_KEYS = new Set(['__discriminator', '__kind', '__option']);

function parseFields(struct: Record<string, unknown>): InstructionArg[] {
    return Object.entries(struct)
        .filter(([name]) => !TAG_KEYS.has(name))
        .map(([name, value]) => parseArg(name, value));
}

function parseArg(name: string, value: unknown): InstructionArg {
    if (isEncodedBytes(value)) {
        return bytesArg(name, value[1]);
    }
    if (Array.isArray(value) || value instanceof Uint8Array) {
        return parseItems({ items: Array.from(value), name, type: argType(value) });
    }
    if (value instanceof Map) {
        const entries = Array.from(value, ([key, item]) => ({ key, value: item }));
        return parseItems({ items: entries, name, type: `Map[${value.size}]` });
    }
    if (isStruct(value)) {
        const children = parseFields(value);
        // An enum variant without a payload is a plain value.
        if (typeof value['__kind'] === 'string' && children.length === 0) {
            return { kind: 'leaf', name, type: 'enum', value: { kind: 'text', value: value['__kind'] } };
        }
        return group({ children, name, type: groupType(value) });
    }
    if (typeof value === 'string') {
        return isAddress(value)
            ? { kind: 'leaf', name, type: argType(value), value: { address: value, kind: 'address' } }
            : { kind: 'leaf', name, type: argType(value), value: { kind: 'string', value } };
    }
    return { kind: 'leaf', name, type: argType(value), value: { kind: 'text', value: String(value) } };
}

// A longer value starts collapsed, so one blob does not push the other fields off the screen.
const MAX_INLINE_BASE64_LENGTH = 256;

function bytesArg(name: string, base64: string): InstructionArg {
    if (base64 === '') {
        return { kind: 'empty', name, type: 'bytes' };
    }
    const value: FieldValue = { kind: 'string', value: base64 };
    if (base64.length <= MAX_INLINE_BASE64_LENGTH) {
        return { kind: 'leaf', name, type: 'bytes', value };
    }
    return group({ children: [{ kind: 'leaf', name: 'base64', type: 'string', value }], name, type: 'bytes' });
}

function parseItems({ name, type, items }: { name: string; type: string; items: unknown[] }): InstructionArg {
    const children = items.map((item, i) => parseArg(`#${i}`, item));
    return group({ children, name, type });
}

function group({ name, type, children }: { name: string; type: string; children: InstructionArg[] }): InstructionArg {
    const [first, ...rest] = children;
    return first ? { children: [first, ...rest], kind: 'group', name, type } : { kind: 'empty', name, type };
}

function groupType(value: Record<string, unknown>): string {
    if (value['__kind']) {
        return String(value['__kind']);
    }
    if (value['__option']) {
        return `Option(${String(value['__option'])})`;
    }
    return 'object';
}

/** The Type column of a list or a scalar. */
export function argType(value: unknown): string {
    if (Array.isArray(value) || value instanceof Uint8Array) {
        return `Array[${value.length}]`;
    }
    if (typeof value === 'string') {
        return isAddress(value) ? 'pubkey' : 'string';
    }
    if (value === null) {
        return 'null';
    }
    return typeof value === 'bigint' ? 'bignum' : typeof value;
}

/** The `[encoding, data]` pair that `@codama/dynamic-parsers` decodes a `bytesTypeNode` to. */
function isEncodedBytes(value: unknown): value is ['base64', string] {
    return Array.isArray(value) && value.length === 2 && value[0] === 'base64' && typeof value[1] === 'string';
}

function isStruct(value: unknown): value is Record<string, unknown> {
    return (
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        !(value instanceof Uint8Array) &&
        !(value instanceof Map)
    );
}
