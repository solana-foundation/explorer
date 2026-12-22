// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import {
    accountValueNode,
    conditionalValueNode,
    instructionAccountNode,
    instructionNode,
    pdaLinkNode,
    pdaValueNode,
} from 'codama';

import { invariant } from '@/app/shared/lib/invariant';

import type { CodamaIdl } from '../../lib/types';
import anchor029Devi from '../../mocks/anchor/anchor-0.29.0-devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH.json';
import anchorLegacyShankWave from '../../mocks/anchor/anchor-legacy-0.9.4-shank-waveQX2yP3H1pVU8djGvEHmYg8uamQ84AuyGtpsrXTF.json';
// simplified versions of codama IDLs
import minimalMock from '../../mocks/codama/simplified/minimalMock';
import programMock1 from '../../mocks/codama/simplified/programMock1';
import programMock2 from '../../mocks/codama/simplified/programMock2';
import programMock3 from '../../mocks/codama/simplified/programMock3';
import programMock4 from '../../mocks/codama/simplified/programMock4';
import type { EnumFieldType, FieldType, StructFieldType, TypeFieldType } from '../formatters/formatted-idl';
import { normalizeAnchorIdl } from '../normalize-anchor-idl';
import { formatCodamaIdl, getUniqPdaNodesFromIxs, useFormatCodamaIdl } from '../use-format-codama-idl';

describe('useFormatCodamaIdl', () => {
    it('should return null without an IDL and the formatted IDL with one', () => {
        const { rerender, result } = renderHook(props => useFormatCodamaIdl(props.idl), {
            initialProps: { idl: undefined },
        });
        expect(result.current).toBeNull();

        rerender({ idl: minimalMock as any });
        expect(result.current).toEqual(formatCodamaIdl(minimalMock as any));
    });
});

describe('formatCodamaIdl', () => {
    it('should format a minimal valid IDL correctly', () => {
        const formatted = formatCodamaIdl(minimalMock as any);

        const ixs = formatted.instructions;
        expect(ixs).toHaveLength(1);
        expect(ixs?.[0]?.name).toBe('initialize');
        expect(ixs?.[0]?.args).toHaveLength(1);
        expect(ixs?.[0]?.accounts).toHaveLength(2);
    });

    it('should leave constants undefined for a native Codama IDL', () => {
        expect(formatCodamaIdl(minimalMock as any).constants).toBeUndefined();
    });

    it('should render legacyConstants carried from a converted legacy Anchor IDL', () => {
        const withConstants = {
            ...minimalMock,
            legacyConstants: [{ name: 'SEED', type: 'bytes', value: '[1, 2, 3]' }],
        };

        const constants = formatCodamaIdl(withConstants as any).constants;
        expect(constants).toHaveLength(1);
        expect(constants?.[0]).toMatchObject({ name: 'SEED', type: 'bytes', value: [1, 2, 3] });
    });

    it('should leave events undefined for a native Codama IDL', () => {
        expect(formatCodamaIdl(minimalMock as any).events).toBeUndefined();
    });

    // Regression: a legacy Anchor IDL (amm_v3 / devi51) loses its events through the Codama conversion.
    // normalizeAnchorIdl carries them on `legacyEvents`; formatCodamaIdl must surface all of them so the
    // Events tab matches production, which renders every event.
    it('should render every event carried from a converted legacy Anchor IDL (amm_v3)', () => {
        const root = normalizeAnchorIdl(anchor029Devi, 'devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH') as CodamaIdl;

        const events = formatCodamaIdl(root).events;

        expect(events).toHaveLength(anchor029Devi.events.length);
        expect(events?.map(event => event.name)).toEqual(anchor029Devi.events.map(event => event.name));

        const swap = events?.find(event => event.name === 'SwapEvent');
        expect(swap?.fieldType?.kind).toBe('struct');
        const fields = (swap?.fieldType as StructFieldType).fields;
        // Fields render like accounts/types: camelCase names, `pubkey` (not `publicKey`), `u64`/`u128`.
        expect(fields).toContainEqual({ name: 'poolState', type: 'pubkey' });
        expect(fields).toContainEqual({ name: 'sqrtPriceX64', type: 'u128' });
        expect(fields).toContainEqual({ name: 'amount0', type: 'u64' });
    });

    // A named enum struct-variant keeps its field names (`{ name: type, … }`) instead of collapsing to a
    // bare positional type list, matching how production renders the variant.
    it('should keep field names on enum struct-variants (graduationMethod)', () => {
        const root = normalizeAnchorIdl(
            anchorLegacyShankWave,
            'waveQX2yP3H1pVU8djGvEHmYg8uamQ84AuyGtpsrXTF',
        ) as CodamaIdl;

        const graduationMethod = formatCodamaIdl(root).types?.find(type => type.name === 'graduationMethod');

        const variants = (graduationMethod?.fieldType as EnumFieldType).variants;
        expect(variants).toContain(
            'whirlpool { splitBps: u16, feeTierIndex: u16, destination: pubkey, unlocked: bool }',
        );
        expect(variants).toContain('manual { splitBps: u16, destination: pubkey }');
    });

    it('should correctly format instruction accounts', () => {
        const formatted = formatCodamaIdl(minimalMock as any);

        const accounts = formatted.instructions?.[0]?.accounts;
        expect(accounts).toHaveLength(2);
        expect(accounts?.[0]).toMatchObject({
            docs: [],
            name: 'config',
            optional: true,
            pda: false,
            signer: false,
            writable: true,
        });
        expect(accounts?.[1]).toMatchObject({
            docs: [],
            name: 'payer',
            optional: false,
            pda: false,
            signer: true,
            writable: true,
        });
    });

    it('should correctly format instruction args', () => {
        const formatted = formatCodamaIdl(minimalMock as any);

        const args = formatted.instructions?.[0]?.args;
        expect(args).toHaveLength(1);
        expect(args?.[0]).toMatchObject({
            name: 'seed',
            type: 'string',
        });
    });

    it('should handle struct type fields correctly', () => {
        const formatted = formatCodamaIdl(programMock3 as any);

        // Find the Config account type
        const accounts = formatted.accounts;
        const configAccount = accounts?.find(a => a.name === 'config');

        expect(configAccount?.fieldType?.kind).toBe('struct');
        const fields = (configAccount?.fieldType as StructFieldType).fields;
        expect(fields?.length).toBeGreaterThan(0);

        const field = fields?.[0];
        expect(field?.name).toEqual('admin');
        expect(field?.type).toEqual('pubkey');
    });

    it('should handle enum types correctly', () => {
        const formatted = formatCodamaIdl(programMock2 as any);

        // Find the accountDiscriminator type that should be an enum
        const types = formatted.types;
        const enumType = types?.find(t => t.name === 'accountDiscriminator');

        expect(enumType?.fieldType?.kind).toBe('enum');
        const variants = (enumType?.fieldType as EnumFieldType).variants;
        expect(variants.length).toEqual(2);
        expect(variants[0]).toEqual('Buffer');
        expect(variants[1]).toEqual('Metadata');
        expect(enumType?.name).toEqual('accountDiscriminator');
    });

    it('should correctly extract PDAs', () => {
        const formatted = formatCodamaIdl(programMock2 as any);

        const pdas = formatted.pdas;
        expect(pdas).toBeDefined();
        expect(pdas?.length).toBeGreaterThan(0);

        // Check one PDA in detail
        const metadataPda = pdas?.find(p => p.name === 'metadata');
        expect(metadataPda?.name).toEqual('metadata');
        expect(metadataPda?.seeds.length).toEqual(3);

        // Verify seed structure
        const seed1 = metadataPda?.seeds[0] as TypeFieldType;
        expect(seed1.kind).toBe('type');
        expect(seed1.name).toEqual('program');
        expect(seed1.type).toEqual('pubkey');

        const seed2 = metadataPda?.seeds[1] as TypeFieldType;
        expect(seed2.kind).toBe('type');
        expect(seed2.name).toEqual('authority');
        expect(seed2.type).toEqual('option(pubkey)');

        const seed3 = metadataPda?.seeds[2] as TypeFieldType;
        expect(seed3.kind).toBe('type');
        expect(seed3.name).toEqual('seed');
        expect(seed3.type).toEqual('seed');
    });

    it('should correctly parse complex data types', () => {
        const formatted = formatCodamaIdl(programMock4 as any);

        const types = formatted.types;
        expect(types?.length).toEqual(3);
        invariant(types, 'expected formatted IDL to contain types');

        const type1 = types[0];
        assert.isDefined(type1);

        expect(type1?.name).toEqual('whirlpoolRewardInfo');
        expect(type1?.fieldType?.kind).toEqual('struct');
        expect((type1.fieldType as StructFieldType).fields?.length).toEqual(5);

        const type1Field1 = (type1.fieldType as StructFieldType).fields?.[0];
        expect(type1Field1?.name).toEqual('mint');
        expect(type1Field1?.type).toEqual('pubkey');

        const type1Field2 = (type1.fieldType as StructFieldType).fields?.[1];
        expect(type1Field2?.name).toEqual('vault');
        expect(type1Field2?.type).toEqual('pubkey');

        const type1Field3 = (type1.fieldType as StructFieldType).fields?.[2];
        expect(type1Field3?.name).toEqual('authority');
        expect(type1Field3?.type).toEqual('pubkey');

        const type1Field4 = (type1.fieldType as StructFieldType).fields?.[3];
        expect(type1Field4?.name).toEqual('emissionsPerSecondX64');
        expect(type1Field4?.type).toEqual('u128');

        const type1Field5 = (type1.fieldType as StructFieldType).fields?.[4];
        expect(type1Field5?.name).toEqual('growthGlobalX64');
        expect(type1Field5?.type).toEqual('u128');

        const type2 = types[1];
        assert.isDefined(type2);

        expect(type2?.name).toEqual('remainingAccountsInfo');
        expect(type2?.fieldType?.kind).toEqual('struct');
        expect((type2.fieldType as StructFieldType).fields?.length).toEqual(2);

        const type2Field1 = (type2.fieldType as StructFieldType).fields?.[0];
        expect(type2Field1?.name).toEqual('accountsType');
        expect(type2Field1?.type).toEqual('accountsType');

        const type2Field2 = (type2.fieldType as StructFieldType).fields?.[1];
        expect(type2Field2?.name).toEqual('optionalAccounts');
        expect(type2Field2?.type).toEqual('option(array(bool, 3))');

        const type3 = types[2];
        assert.isDefined(type3);

        expect(type3?.name).toEqual('accountsType');
        expect(type3?.fieldType?.kind).toEqual('enum');
        expect((type3.fieldType as EnumFieldType).variants?.length).toEqual(2);
        expect((type3.fieldType as EnumFieldType).variants).toEqual(['TokenTransferHooks', 'TokenExtraAccountMetas']);
    });

    it('should handle program errors correctly', () => {
        const formatted = formatCodamaIdl(programMock1 as any);

        const errors = formatted.errors;
        expect(errors).toHaveLength(2);

        const error1 = errors?.[0];
        expect(error1?.code).toEqual('6000');
        expect(error1?.message).toEqual('Program is paused');
        expect(error1?.name).toEqual('programPaused');

        const error2 = errors?.[1];
        expect(error2?.code).toEqual('6001');
        expect(error2?.message).toEqual('Program is already initialized');
        expect(error2?.name).toEqual('programIsAlreadyInitialized');
    });

    it('should deduplicate PDAs that appear in multiple instructions', () => {
        // Create a mock with duplicate PDAs
        const mockWithDuplicatePdas = {
            ...minimalMock,
            program: {
                ...minimalMock.program,
                instructions: [
                    {
                        ...minimalMock.program.instructions[0],
                        accounts: [
                            {
                                defaultValue: {
                                    kind: 'pdaValueNode',
                                    pda: {
                                        kind: 'pdaNode',
                                        name: 'pdaAccount',
                                        seeds: [],
                                    },
                                },
                                docs: [],
                                isOptional: false,
                                isSigner: false,
                                isWritable: true,
                                name: 'pdaAccount',
                            },
                        ],
                    },
                    {
                        ...minimalMock.program.instructions[0],
                        accounts: [
                            {
                                defaultValue: {
                                    kind: 'pdaValueNode',
                                    pda: {
                                        kind: 'pdaNode',
                                        name: 'pdaAccount',
                                        seeds: [],
                                    },
                                },
                                docs: [],
                                isOptional: false,
                                isSigner: false,
                                isWritable: true,
                                name: 'pdaAccount',
                            },
                        ],
                        name: 'anotherIx',
                    },
                ],
            },
        };

        const formatted = formatCodamaIdl(mockWithDuplicatePdas as any);

        const pdas = formatted.pdas;
        expect(pdas).toBeDefined();
        expect(pdas?.length).toEqual(1);
    });

    it('should parse conditional PDA accounts', () => {
        // Create a mock with conditional PDA
        const mockWithConditionalPda = {
            ...minimalMock,
            program: {
                ...minimalMock.program,
                instructions: [
                    {
                        ...minimalMock.program.instructions[0],
                        accounts: [
                            {
                                defaultValue: {
                                    condition: { boolean: true, kind: 'booleanValueNode' },
                                    ifFalse: {
                                        kind: 'pdaValueNode',
                                        pda: {
                                            kind: 'pdaNode',
                                            name: 'falsePda',
                                            seeds: [],
                                        },
                                    },
                                    ifTrue: {
                                        kind: 'pdaValueNode',
                                        pda: {
                                            kind: 'pdaNode',
                                            name: 'truePda',
                                            seeds: [],
                                        },
                                    },
                                    kind: 'conditionalValueNode',
                                },
                                docs: [],
                                isOptional: false,
                                isSigner: false,
                                isWritable: true,
                                name: 'conditionalAccount',
                            },
                        ],
                    },
                ],
            },
        };

        const formatted = formatCodamaIdl(mockWithConditionalPda as any);

        const pdas = formatted.pdas;
        expect(pdas).toBeDefined();
        expect(pdas?.length).toBe(2);

        // Should extract both the true and false conditions
        expect(pdas?.some(p => p.name === 'truePda')).toBe(true);
        expect(pdas?.some(p => p.name === 'falsePda')).toBe(true);
    });

    it('should handle PDA links correctly', () => {
        // Create a mock with PDA links
        const mockWithPdaLinks = {
            ...minimalMock,
            program: {
                ...minimalMock.program,
                instructions: [
                    {
                        ...minimalMock.program.instructions[0],
                        accounts: [
                            {
                                defaultValue: {
                                    kind: 'pdaValueNode',
                                    pda: {
                                        kind: 'pdaLinkNode',
                                        name: 'linkedPda',
                                    },
                                },
                                docs: [],
                                isOptional: false,
                                isSigner: false,
                                isWritable: true,
                                name: 'pdaAccount',
                            },
                        ],
                    },
                ],
                pdas: [
                    {
                        docs: ['Linked PDA docs'],
                        kind: 'pdaNode',
                        name: 'linkedPda',
                        seeds: [
                            {
                                docs: ['Seed 1 docs'],
                                kind: 'variablePdaSeedNode',
                                name: 'seed1',
                                type: { encoding: 'utf8', kind: 'stringTypeNode' },
                            },
                        ],
                    },
                ],
            },
        };

        const formatted = formatCodamaIdl(mockWithPdaLinks as any);

        const pdas = formatted.pdas;
        expect(pdas).toBeDefined();
        expect(pdas?.length).toBe(1);

        // Should have linked the PDA from instructions to program.pdas
        const linkedPda = pdas?.[0];
        expect(linkedPda?.name).toBe('linkedPda');
        expect(linkedPda?.docs).toEqual(['Linked PDA docs']);

        // Should have extracted seeds from the linked PDA
        expect(linkedPda?.seeds.length).toBe(1);
        const seed = linkedPda?.seeds[0] as FieldType;
        expect((seed as any).name).toBe('seed1');
        expect(seed.docs).toEqual(['Seed 1 docs']);
        expect(seed.kind).toBe('type');
    });

    it('should handle different seed types', () => {
        // Create a mock with different seed types
        const mockWithSeedTypes = {
            ...minimalMock,
            program: {
                ...minimalMock.program,
                instructions: [
                    {
                        ...minimalMock.program.instructions[0],
                        accounts: [
                            {
                                defaultValue: {
                                    kind: 'pdaValueNode',
                                    pda: {
                                        kind: 'pdaLinkNode',
                                        name: 'multiSeedPda',
                                    },
                                },
                                docs: [],
                                isOptional: false,
                                isSigner: false,
                                isWritable: true,
                                name: 'pdaAccount',
                            },
                        ],
                    },
                ],
                pdas: [
                    {
                        docs: [],
                        kind: 'pdaNode',
                        name: 'multiSeedPda',
                        seeds: [
                            {
                                docs: ['Variable seed'],
                                kind: 'variablePdaSeedNode',
                                name: 'variableSeed',
                                type: { encoding: 'utf8', kind: 'stringTypeNode' },
                            },
                            {
                                kind: 'constantPdaSeedNode',
                                type: { encoding: 'utf8', kind: 'stringTypeNode' },
                                value: {
                                    kind: 'stringValueNode',
                                    string: 'constant-seed',
                                },
                            },
                            {
                                kind: 'constantPdaSeedNode',
                                type: { kind: 'publicKeyTypeNode' },
                                value: {
                                    kind: 'programIdValueNode',
                                },
                            },
                        ],
                    },
                ],
            },
        };

        const formatted = formatCodamaIdl(mockWithSeedTypes as any);

        const pdas = formatted.pdas;
        expect(pdas).toBeDefined();
        expect(pdas?.length).toBe(1);

        const multiSeedPda = pdas?.[0];
        expect(multiSeedPda?.seeds.length).toBe(3);

        // Check variable seed
        const variableSeed = multiSeedPda?.seeds[0] as FieldType;
        expect((variableSeed as any).name).toBe('variableSeed');
        expect(variableSeed.docs).toEqual(['Variable seed']);

        // Check constant string seed
        const constantSeed = multiSeedPda?.seeds[1] as FieldType;
        expect((constantSeed as any).name).toBe('constant-seed');
        expect(constantSeed.docs).toEqual([]);

        // Check programId seed
        const programIdSeed = multiSeedPda?.seeds[2] as FieldType;
        expect((programIdSeed as any).name).toBe('programId');
        expect(programIdSeed.docs).toEqual([]);
    });
});

describe('getUniqPdaNodesFromIxs — conditional branches', () => {
    const makeIxWithConditional = (
        ifTrue: Parameters<typeof conditionalValueNode>[0]['ifTrue'],
        ifFalse: Parameters<typeof conditionalValueNode>[0]['ifFalse'],
    ) =>
        instructionNode({
            accounts: [
                instructionAccountNode({
                    defaultValue: conditionalValueNode({
                        condition: accountValueNode('authority'),
                        ifFalse,
                        ifTrue,
                    }),
                    isSigner: false,
                    isWritable: true,
                    name: 'target',
                }),
            ],
            name: 'ix',
        });

    it('should not throw when only ifTrue is a PdaValueNode', () => {
        const ix = makeIxWithConditional(pdaValueNode(pdaLinkNode('poll')), accountValueNode('authority'));
        expect(() => getUniqPdaNodesFromIxs([ix])).not.toThrow();
        const result = getUniqPdaNodesFromIxs([ix]);
        expect(result).toHaveLength(1);
        expect(result[0]?.pda.name).toBe('poll');
    });

    it('should not throw when only ifFalse is a PdaValueNode', () => {
        const ix = makeIxWithConditional(accountValueNode('authority'), pdaValueNode(pdaLinkNode('otherPda')));
        expect(() => getUniqPdaNodesFromIxs([ix])).not.toThrow();
        const result = getUniqPdaNodesFromIxs([ix]);
        expect(result).toHaveLength(1);
        expect(result[0]?.pda.name).toBe('otherPda');
    });

    it('should collect both PdaValueNode branches when both are PDAs', () => {
        const ix = makeIxWithConditional(pdaValueNode(pdaLinkNode('pdaA')), pdaValueNode(pdaLinkNode('pdaB')));
        const result = getUniqPdaNodesFromIxs([ix]);
        expect(result.map(r => r.pda.name).sort()).toEqual(['pdaA', 'pdaB']);
    });
});
