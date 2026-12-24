import { describe, expect, it } from 'vitest';

import { parseArgument } from '../parse-argument';

const ADDRESS = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin';

describe('parseArgument', () => {
    it.each([
        ['an address', ADDRESS, { address: ADDRESS, kind: 'address' }],
        ['a bigint', 5_000_000_000n, { kind: 'number', value: '5000000000' }],
        ['a decimal string', '-1.5', { kind: 'number', value: '-1.5' }],
        ['a boolean', false, { kind: 'boolean', value: false }],
        ['an absent value', null, { kind: 'empty' }],
        ['free text', 'claim at evil.example', { kind: 'text' }],
        ['one word', 'claim', { kind: 'text' }],
        ['a typed byte array', new Uint8Array([99, 108]), { kind: 'text' }],
        ['a list of bytes that can spell text', [...new TextEncoder().encode('evil.com')], { kind: 'text' }],
        ['a short list of numbers', [50, 50], { items: [number('50'), number('50')], kind: 'list' }],
    ])('should parse %s', (_case, value, expected) => {
        expect(parseArgument(value)).toEqual(expected);
    });

    it('should name the variant of an enum, and mark a variant that is not a name as text', () => {
        expect(parseArgument({ side: { __kind: 'Buy' } })).toEqual(
            record(['side', record(['__kind', { kind: 'variant', name: 'Buy' }])]),
        );
        expect(parseArgument({ __kind: 'evil.example' })).toEqual(record(['__kind', { kind: 'text' }]));
    });

    it('should drop a field whose key is not a name', () => {
        expect(parseArgument({ 0: 2, amount: 3, 'claim at evil.example': 1 })).toEqual(
            record(['0', number('2')], ['amount', number('3')]),
        );
    });
});

function number(value: string) {
    return { kind: 'number', value };
}

function record(...fields: [string, unknown][]) {
    return { fields, kind: 'record' };
}
