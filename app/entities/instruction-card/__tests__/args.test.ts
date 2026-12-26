import { address, getBase58Decoder, none, some } from '@solana/kit';
import {
    arrayTypeNode,
    booleanTypeNode,
    bytesTypeNode,
    definedTypeLinkNode,
    definedTypeNode,
    enumEmptyVariantTypeNode,
    enumStructVariantTypeNode,
    enumTupleVariantTypeNode,
    enumTypeNode,
    fixedCountNode,
    fixedSizeTypeNode,
    mapTypeNode,
    numberTypeNode,
    optionTypeNode,
    prefixedCountNode,
    programNode,
    publicKeyTypeNode,
    rootNode,
    sizePrefixTypeNode,
    solAmountTypeNode,
    stringTypeNode,
    structFieldTypeNode,
    structTypeNode,
    tupleTypeNode,
    type TypeNode,
} from 'codama';
import { describe, expect, it } from 'vitest';

import { parseCodamaArgs, rustType } from '../model/args';

const KEY = '2W7rVWpiRMzex7sGBnww6sozQp94xFBzCGYUzUKZw2X4';

describe('parseCodamaArgs', () => {
    it('should drop the discriminator and the enum and option tag keys', () => {
        expect(parseCodamaArgs({ __discriminator: 0, __kind: 'A', __option: 'Some', discriminator: 3 })).toEqual([]);
    });

    it('should parse a decoded enum as its variant without the discriminator tag', () => {
        const [data, scalar] = parseCodamaArgs({
            data: { __discriminator: 2, __kind: 'Lamports', value: 2 },
            scalar: { __discriminator: 1, __kind: 'Burning' },
        });

        expect(scalar).toEqual(textLeaf('scalar', 'enum', 'Burning'));
        expect(data).toEqual({
            children: [textLeaf('value', 'number', '2')],
            kind: 'group',
            name: 'data',
            type: 'Lamports',
        });
    });

    it('should keep field order', () => {
        const data = Object.fromEntries([
            ['b', 1],
            ['discriminator', 0],
            ['a', 2],
        ]);
        const names = parseCodamaArgs(data).map(arg => arg.name);

        expect(names).toEqual(['b', 'a']);
    });

    it('should parse an address as a pubkey and any other string as a string', () => {
        const [key, text, word] = parseCodamaArgs({ key: KEY, text: '>=', word: 'Buy' });

        expect(key).toEqual({
            kind: 'leaf',
            name: 'key',
            type: 'pubkey',
            value: { address: address(KEY), kind: 'address' },
        });
        expect(text).toEqual({ kind: 'leaf', name: 'text', type: 'string', value: { kind: 'string', value: '>=' } });
        expect(word).toEqual({ kind: 'leaf', name: 'word', type: 'string', value: { kind: 'string', value: 'Buy' } });
    });

    it('should parse any string of 32 base58 bytes as a pubkey', () => {
        const hash = getBase58Decoder().decode(new Uint8Array(32).fill(7));

        expect(parseCodamaArgs({ hash })).toMatchObject([{ name: 'hash', type: 'pubkey' }]);
    });

    it('should label numbers, bigints, booleans and null by their runtime type', () => {
        expect(parseCodamaArgs({ a: 4, b: 40305008n, c: true, d: null })).toEqual([
            textLeaf('a', 'number', '4'),
            textLeaf('b', 'bignum', '40305008'),
            textLeaf('c', 'boolean', 'true'),
            textLeaf('d', 'null', 'null'),
        ]);
    });

    it('should keep every digit of a bigint above Number.MAX_SAFE_INTEGER', () => {
        expect(parseCodamaArgs({ amount: 2n ** 64n - 1n })).toEqual([
            textLeaf('amount', 'bignum', '18446744073709551615'),
        ]);
    });

    it('should label an enum by its variant, an option by its state and a plain struct as object', () => {
        const [option, struct, variant] = parseCodamaArgs({
            option: some(1),
            struct: { x: 1 },
            variant: { __kind: 'Lamports', value: 2 },
        });

        expect(variant).toMatchObject({ kind: 'group', type: 'Lamports' });
        expect(option).toMatchObject({ kind: 'group', type: 'Option(Some)' });
        expect(struct).toMatchObject({ kind: 'group', type: 'object' });
        expect(variant).toMatchObject({ children: [textLeaf('value', 'number', '2')] });
    });

    it('should keep a nested field named discriminator', () => {
        const [config] = parseCodamaArgs({ config: { discriminator: 7 }, discriminator: 1 });

        expect(config).toEqual({
            children: [textLeaf('discriminator', 'number', '7')],
            kind: 'group',
            name: 'config',
            type: 'object',
        });
    });

    it('should name array and byte array items by position', () => {
        const [bytes, list] = parseCodamaArgs({ bytes: new Uint8Array([7, 8]), list: [{ __kind: 'A', value: 1 }] });

        expect(list).toEqual({
            children: [{ children: [textLeaf('value', 'number', '1')], kind: 'group', name: '#0', type: 'A' }],
            kind: 'group',
            name: 'list',
            type: 'Array[1]',
        });
        expect(bytes).toEqual({
            children: [textLeaf('#0', 'number', '7'), textLeaf('#1', 'number', '8')],
            kind: 'group',
            name: 'bytes',
            type: 'Array[2]',
        });
    });

    it('should parse a short bytes value as one base64 value', () => {
        expect(parseCodamaArgs({ hash: ['base64', 'AQID'] })).toEqual([
            { kind: 'leaf', name: 'hash', type: 'bytes', value: { kind: 'string', value: 'AQID' } },
        ]);
    });

    it('should parse a long bytes value as a group that holds the base64 value', () => {
        const base64 = 'A'.repeat(400);

        expect(parseCodamaArgs({ entries: ['base64', base64] })).toEqual([
            {
                children: [{ kind: 'leaf', name: 'base64', type: 'string', value: { kind: 'string', value: base64 } }],
                kind: 'group',
                name: 'entries',
                type: 'bytes',
            },
        ]);
    });

    it('should parse a value with nothing to expand as an empty row', () => {
        expect(
            parseCodamaArgs({
                bytes: ['base64', ''],
                empty: [],
                map: new Map(),
                none: none(),
            }),
        ).toEqual([
            { kind: 'empty', name: 'bytes', type: 'bytes' },
            { kind: 'empty', name: 'empty', type: 'Array[0]' },
            { kind: 'empty', name: 'map', type: 'Map[0]' },
            { kind: 'empty', name: 'none', type: 'Option(None)' },
        ]);
    });

    it('should parse an enum variant without a payload as an enum value', () => {
        expect(parseCodamaArgs({ list: [{ __kind: 'Arm' }], unit: { __kind: 'A' } })).toEqual([
            { children: [textLeaf('#0', 'enum', 'Arm')], kind: 'group', name: 'list', type: 'Array[1]' },
            textLeaf('unit', 'enum', 'A'),
        ]);
    });

    it('should parse each map entry as a row that holds its key and value', () => {
        const [map] = parseCodamaArgs({ map: new Map([[KEY, 5n]]) });

        expect(map).toEqual({
            children: [
                {
                    children: [
                        {
                            kind: 'leaf',
                            name: 'key',
                            type: 'pubkey',
                            value: { address: address(KEY), kind: 'address' },
                        },
                        textLeaf('value', 'bignum', '5'),
                    ],
                    kind: 'group',
                    name: '#0',
                    type: 'object',
                },
            ],
            kind: 'group',
            name: 'map',
            type: 'Map[1]',
        });
    });

    it('should parse a struct map key as a group', () => {
        const [map] = parseCodamaArgs({ map: new Map([[{ mint: KEY }, 5n]]) });

        expect(map).toMatchObject({
            children: [
                {
                    children: [
                        {
                            children: [{ name: 'mint', type: 'pubkey' }],
                            kind: 'group',
                            name: 'key',
                            type: 'object',
                        },
                        textLeaf('value', 'bignum', '5'),
                    ],
                },
            ],
        });
    });

    it('should return no rows when there is no data', () => {
        expect(parseCodamaArgs(undefined)).toEqual([]);
    });

    it('should show data that is not a struct as a single row', () => {
        expect(parseCodamaArgs(null)).toEqual([textLeaf('data', 'null', 'null')]);
        expect(parseCodamaArgs([1])).toMatchObject([{ kind: 'group', name: 'data', type: 'Array[1]' }]);
    });
});

describe('parseCodamaArgs with an IDL type', () => {
    const u8 = numberTypeNode('u8');
    const u64 = numberTypeNode('u64');
    const status = enumTypeNode([
        enumEmptyVariantTypeNode('idle'),
        enumStructVariantTypeNode('active', structTypeNode([structFieldTypeNode({ name: 'since', type: u64 })])),
        enumTupleVariantTypeNode('pair', tupleTypeNode([u8, publicKeyTypeNode()])),
    ]);
    const point = structTypeNode([
        structFieldTypeNode({ name: 'x', type: u8 }),
        structFieldTypeNode({ name: 'y', type: u8 }),
    ]);
    const root = rootNode(
        programNode({
            definedTypes: [
                definedTypeNode({ name: 'status', type: status }),
                definedTypeNode({ name: 'point', type: point }),
            ],
            name: 'test',
            publicKey: KEY,
        }),
    );

    function parse(data: Record<string, unknown>, fields: Record<string, TypeNode>) {
        const type = structTypeNode(Object.entries(fields).map(([name, type]) => structFieldTypeNode({ name, type })));
        return parseCodamaArgs(data, { root, type });
    }

    it('should label numbers, booleans, strings and pubkeys by their Rust types', () => {
        expect(
            parse(
                { count: 647, flag: true, key: KEY, total: 2n ** 64n - 1n },
                { count: numberTypeNode('u16'), flag: booleanTypeNode(), key: publicKeyTypeNode(), total: u64 },
            ),
        ).toEqual([
            textLeaf('count', 'u16', '647'),
            textLeaf('flag', 'bool', 'true'),
            { kind: 'leaf', name: 'key', type: 'Pubkey', value: { address: address(KEY), kind: 'address' } },
            textLeaf('total', 'u64', '18446744073709551615'),
        ]);
    });

    it('should show a String field that reads as an address as a string', () => {
        expect(
            parse({ name: KEY }, { name: sizePrefixTypeNode(stringTypeNode('utf8'), numberTypeNode('u32')) }),
        ).toEqual([{ kind: 'leaf', name: 'name', type: 'String', value: { kind: 'string', value: KEY } }]);
    });

    it('should label the number inside an amount by its format', () => {
        expect(parse({ lamports: 5n }, { lamports: solAmountTypeNode(u64) })).toEqual([
            textLeaf('lamports', 'u64', '5'),
        ]);
    });

    it('should label bytes as Vec<u8> and fixed-size bytes as a u8 array', () => {
        expect(
            parse(
                { hash: ['base64', 'AQID'], tail: ['base64', 'AQ=='] },
                { hash: fixedSizeTypeNode(bytesTypeNode(), 3), tail: bytesTypeNode() },
            ),
        ).toMatchObject([
            { name: 'hash', type: '[u8; 3]' },
            { name: 'tail', type: 'Vec<u8>' },
        ]);
    });

    it('should label each item of a Vec and a fixed array by the item type', () => {
        const [array, list] = parse(
            { array: [1, 2], list: [3n] },
            {
                array: arrayTypeNode(u8, fixedCountNode(2)),
                list: arrayTypeNode(u64, prefixedCountNode(numberTypeNode('u32'))),
            },
        );

        expect(list).toEqual({ children: [textLeaf('#0', 'u64', '3')], kind: 'group', name: 'list', type: 'Vec<u64>' });
        expect(array).toEqual({
            children: [textLeaf('#0', 'u8', '1'), textLeaf('#1', 'u8', '2')],
            kind: 'group',
            name: 'array',
            type: '[u8; 2]',
        });
    });

    it('should label an option by its item type and show None as a value', () => {
        const option = optionTypeNode(u64);

        expect(parse({ a: some(5n), b: none() }, { a: option, b: option })).toEqual([
            { children: [textLeaf('value', 'u64', '5')], kind: 'group', name: 'a', type: 'Option<u64>' },
            textLeaf('b', 'Option<u64>', 'None'),
        ]);
    });

    it('should label a defined struct by its name and its fields by their types', () => {
        expect(parse({ origin: { x: 1, y: 2 } }, { origin: definedTypeLinkNode('point') })).toEqual([
            {
                children: [textLeaf('x', 'u8', '1'), textLeaf('y', 'u8', '2')],
                kind: 'group',
                name: 'origin',
                type: 'Point',
            },
        ]);
    });

    it('should label a defined enum by its name and variant, and type the fields of each variant', () => {
        const link = definedTypeLinkNode('status');
        const [active, idle, pair] = parse(
            {
                active: { __discriminator: 1, __kind: 'Active', since: 9n },
                idle: { __discriminator: 0, __kind: 'Idle' },
                pair: { __discriminator: 2, __kind: 'Pair', fields: [1, KEY] },
            },
            { active: link, idle: link, pair: link },
        );

        expect(active).toEqual({
            children: [textLeaf('since', 'u64', '9')],
            kind: 'group',
            name: 'active',
            type: 'Status::Active',
        });
        expect(idle).toEqual(textLeaf('idle', 'Status', 'Idle'));
        expect(pair).toMatchObject({
            children: [{ children: [{ type: 'u8' }, { type: 'Pubkey' }], name: 'fields', type: '(u8, Pubkey)' }],
            type: 'Status::Pair',
        });
    });

    it('should label a map and each of its entries by the key and value types', () => {
        const [map] = parse(
            { map: new Map([[KEY, 5n]]) },
            { map: mapTypeNode(publicKeyTypeNode(), u64, prefixedCountNode(u8)) },
        );

        expect(map).toMatchObject({
            children: [{ children: [{ type: 'Pubkey' }, { type: 'u64' }], name: '#0', type: '(Pubkey, u64)' }],
            type: 'HashMap<Pubkey, u64>',
        });
    });

    it('should label a map decoded as a plain object by the key and value types', () => {
        const map = mapTypeNode(
            sizePrefixTypeNode(stringTypeNode('utf8'), numberTypeNode('u32')),
            u64,
            prefixedCountNode(u8),
        );

        expect(parse({ rates: { base: 10n } }, { rates: map })).toEqual([
            {
                children: [
                    {
                        children: [
                            { kind: 'leaf', name: 'key', type: 'String', value: { kind: 'string', value: 'base' } },
                            textLeaf('value', 'u64', '10'),
                        ],
                        kind: 'group',
                        name: '#0',
                        type: '(String, u64)',
                    },
                ],
                kind: 'group',
                name: 'rates',
                type: 'HashMap<String, u64>',
            },
        ]);
    });

    it('should keep a string array that starts with base64 as an array', () => {
        const string = sizePrefixTypeNode(stringTypeNode('utf8'), numberTypeNode('u32'));
        const [list, pair] = parse(
            { list: ['base64', 'hello'], pair: ['base64', 'hello'] },
            {
                list: arrayTypeNode(string, prefixedCountNode(numberTypeNode('u32'))),
                pair: tupleTypeNode([string, string]),
            },
        );
        const items = [
            { kind: 'leaf', name: '#0', type: 'String', value: { kind: 'string', value: 'base64' } },
            { kind: 'leaf', name: '#1', type: 'String', value: { kind: 'string', value: 'hello' } },
        ];

        expect(list).toEqual({ children: items, kind: 'group', name: 'list', type: 'Vec<String>' });
        expect(pair).toEqual({ children: items, kind: 'group', name: 'pair', type: '(String, String)' });
    });

    it('should fall back to the JavaScript type of a field the IDL type does not declare', () => {
        expect(parse({ extra: 4, known: 1 }, { known: u8 })).toEqual([
            textLeaf('extra', 'number', '4'),
            textLeaf('known', 'u8', '1'),
        ]);
    });

    it('should not loop on type links that point at each other', () => {
        const loop = rootNode(
            programNode({
                definedTypes: [
                    definedTypeNode({ name: 'a', type: definedTypeLinkNode('b') }),
                    definedTypeNode({ name: 'b', type: definedTypeLinkNode('a') }),
                ],
                name: 'loop',
                publicKey: KEY,
            }),
        );
        const type = structTypeNode([structFieldTypeNode({ name: 'value', type: definedTypeLinkNode('a') })]);

        expect(parseCodamaArgs({ value: 1 }, { root: loop, type })).toEqual([textLeaf('value', 'A', '1')]);
    });
});

describe('rustType', () => {
    it('should read nested types as Rust source does', () => {
        expect(
            rustType(
                optionTypeNode(arrayTypeNode(definedTypeLinkNode('point'), prefixedCountNode(numberTypeNode('u32')))),
            ),
        ).toBe('Option<Vec<Point>>');
    });
});

function textLeaf(name: string, type: string, value: string) {
    return { kind: 'leaf', name, type, value: { kind: 'text', value } };
}
