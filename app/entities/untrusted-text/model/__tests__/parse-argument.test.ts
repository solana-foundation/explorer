import { gen } from '@__fixtures__/gen';
import { describe, expect, it } from 'vitest';

import { parseArgument } from '../parse-argument';

const ADDRESS = gen.address(1);

describe('parseArgument', () => {
    it.each([
        ['an address', ADDRESS, { address: ADDRESS, kind: 'address' }],
        ['a bigint', 5_000_000_000n, { kind: 'number', value: '5000000000' }],
        ['a decimal string', '-1.5', { kind: 'number', value: '-1.5' }],
        ['a boolean', false, { kind: 'boolean', value: false }],
        ['an absent value', null, { kind: 'empty' }],
        ['free text', 'claim at evil.example', { kind: 'text' }],
        ['one word', 'claim', { kind: 'text' }],
        ['a number before a word', '5 claim', { kind: 'text' }],
        ['a number after a word', 'claim 5', { kind: 'text' }],
        ['a number over the length limit', '1'.repeat(81), { kind: 'text' }],
        ['a typed byte array', new Uint8Array([99, 108]), { kind: 'text' }],
        ['a list of bytes that can spell text', [...new TextEncoder().encode('evil.com')], { kind: 'text' }],
        ['a list of the highest byte', Array(8).fill(255), { kind: 'text' }],
        ['a list too short for text', Array(7).fill(50), { items: Array(7).fill(number('50')), kind: 'list' }],
        ['a list with a number over a byte', Array(8).fill(256), { items: Array(8).fill(number('256')), kind: 'list' }],
    ])('should parse %s', (_case, value, expected) => {
        expect(parseArgument(value)).toEqual(expected);
    });

    it('should name the variant of an enum, and mark a variant that is not a name as text', () => {
        expect(parseArgument({ side: { __kind: 'Buy' } })).toEqual(
            record(['side', record(['__kind', { kind: 'variant', name: 'Buy' }])]),
        );
        expect(parseArgument({ __kind: 'evil.example' })).toEqual(record(['__kind', { kind: 'text' }]));
        expect(parseArgument({ __kind: 'Tell them to claim' })).toEqual(record(['__kind', { kind: 'text' }]));
    });

    it.each([
        ['an absent option', '__option', 'None'],
        ['a present option', '__option', 'Some'],
        ['an instruction of a token batch', 'type', 'TransferChecked'],
    ])('should name %s', (_case, key, value) => {
        expect(parseArgument({ [key]: value })).toEqual(record([key, { kind: 'variant', name: value }]));
    });

    it.each([
        ['an option', '__option', 'Claim'],
        ['a type', 'type', 'Claim'],
        ['any other field', 'memo', 'TransferChecked'],
    ])('should mark a word outside the closed list of %s as text', (_case, key, value) => {
        expect(parseArgument({ [key]: value })).toEqual(record([key, { kind: 'text' }]));
    });

    it('should drop a field whose key is not a name', () => {
        expect(parseArgument({ 0: 2, amount: 3, 'claim at evil.example': 1, 'claim it now': 1 })).toEqual(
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
