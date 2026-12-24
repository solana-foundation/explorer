import type { SupportedIdl } from '../../lib/types';
import ammV3Legacy from '../../mocks/anchor/anchor-0.29.0-devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH.json';
import ammV3Modern from '../../mocks/anchor/anchor-0.30.1-devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH.json';
import codamaPmp from '../../mocks/codama/codama-1.0.0-ProgM6JCCvbYkfKqJYHePx4xxSUSqJp7rh8Lyv7nk7S.json';
import {
    buildInstructionNameResolver,
    buildInstructionNameTable,
    buildProgramIdlNames,
    buildProgramName,
    type InstructionNameTable,
    matchInstructionName,
} from '../instruction-name-table';

const VOTING_ADDRESS = 'AXcxp15oz1L4YYtqZo6Qt6EkUj1jtLR6wXYqaJvn4oye';

// A resolved Anchor IDL (snake_case names + 8-byte discriminators), shaped like the on-chain Voting DApp.
const anchorIdl = {
    address: VOTING_ADDRESS,
    instructions: [
        { accounts: [], args: [], discriminator: [193, 22, 99, 197, 18, 33, 115, 117], name: 'initialize_poll' },
        { accounts: [], args: [], discriminator: [227, 110, 155, 23, 136, 126, 172, 25], name: 'vote' },
    ],
    metadata: { name: 'voting', spec: '0.1.0', version: '0.1.0' },
} as unknown as SupportedIdl;

describe('instruction-name-table', () => {
    describe('Anchor IDL', () => {
        const table = buildInstructionNameTable(anchorIdl);

        it('should resolve a snake_case instruction to Title Case by discriminator, ignoring trailing args', () => {
            const data = Uint8Array.from([193, 22, 99, 197, 18, 33, 115, 117, 1, 2, 3]);
            expect(matchInstructionName(table, data)).toBe('Initialize Poll');
        });

        it('should resolve a single-word instruction', () => {
            expect(matchInstructionName(table, Uint8Array.from([227, 110, 155, 23, 136, 126, 172, 25]))).toBe('Vote');
        });

        it('should return undefined for an unknown discriminator', () => {
            expect(matchInstructionName(table, Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0]))).toBeUndefined();
        });

        it('should return undefined when the data is shorter than the discriminator', () => {
            expect(matchInstructionName(table, Uint8Array.from([193, 22]))).toBeUndefined();
        });
    });

    describe('Codama IDL (Program Metadata)', () => {
        const table = buildInstructionNameTable(codamaPmp as unknown as SupportedIdl);

        // Program Metadata uses single-byte (u8) field discriminators at offset 0.
        it.each([
            [0, 'Write'],
            [1, 'Initialize'],
            [2, 'Set Authority'],
        ])('should resolve the u8 discriminator %i to its camelCase name in Title Case', (disc, expected) => {
            expect(matchInstructionName(table, Uint8Array.from([disc]))).toBe(expected);
        });

        it('should return undefined for an unused discriminator byte', () => {
            expect(matchInstructionName(table, Uint8Array.from([250]))).toBeUndefined();
        });
    });

    describe('longest-prefix matching', () => {
        // A short discriminator must never shadow a longer, more specific one.
        const table: InstructionNameTable = [
            { discriminator: Uint8Array.from([1]), name: 'Short' },
            { discriminator: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]), name: 'Long' },
        ];

        it('should prefer the longest matching discriminator', () => {
            expect(matchInstructionName(table, Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]))).toBe('Long');
        });

        it('should fall back to the short match when the long one does not apply', () => {
            expect(matchInstructionName(table, Uint8Array.from([1, 9, 9]))).toBe('Short');
        });
    });

    describe('buildInstructionNameResolver (precedence)', () => {
        const programMetadataIdl = codamaPmp as unknown as SupportedIdl;

        // An Anchor IDL whose 8-byte discriminator starts with byte 1 — the same byte program-metadata's
        // u8 discriminator claims — so the two tables overlap on the same instruction data.
        const overlappingAnchorIdl = {
            instructions: [
                { accounts: [], args: [], discriminator: [1, 2, 3, 4, 5, 6, 7, 8], name: 'anchor_initialize' },
            ],
            metadata: { name: 'overlap', spec: '0.1.0', version: '0.1.0' },
        } as unknown as SupportedIdl;

        const overlappingData = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);

        it('should prefer the program-metadata name over Anchor even when Anchor matches more bytes', () => {
            // program-metadata's 1-byte disc wins over Anchor's 8-byte disc: source order, not longest prefix.
            const resolve = buildInstructionNameResolver([programMetadataIdl, overlappingAnchorIdl]);
            expect(resolve?.(overlappingData)).toBe('Initialize');
        });

        it('should honor the order it is given (Anchor first wins)', () => {
            const resolve = buildInstructionNameResolver([overlappingAnchorIdl, programMetadataIdl]);
            expect(resolve?.(overlappingData)).toBe('Anchor Initialize');
        });

        it('should fall through to Anchor when program-metadata does not name the instruction', () => {
            const resolve = buildInstructionNameResolver([programMetadataIdl, anchorIdl]);
            expect(resolve?.(Uint8Array.from([193, 22, 99, 197, 18, 33, 115, 117]))).toBe('Initialize Poll');
        });

        it('should return undefined when no table names the instruction', () => {
            const resolve = buildInstructionNameResolver([programMetadataIdl, anchorIdl]);
            expect(resolve?.(Uint8Array.from([99, 99, 99, 99, 99, 99, 99, 99]))).toBeUndefined();
        });

        it('should return no resolver when no IDL yields a usable table', () => {
            expect(buildInstructionNameResolver([undefined, undefined])).toBeUndefined();
            expect(buildInstructionNameResolver([])).toBeUndefined();
        });
    });

    describe('buildProgramName', () => {
        it('should title-case an Anchor metadata.name', () => {
            expect(buildProgramName([anchorIdl])).toBe('Voting');
        });

        it('should title-case a Codama program.name', () => {
            expect(buildProgramName([codamaPmp as unknown as SupportedIdl])).toBe('Program Metadata');
        });

        it('should take the first IDL in order that names the program', () => {
            const unnamed = { instructions: [], metadata: { spec: '0.1.0' } } as unknown as SupportedIdl;
            expect(buildProgramName([unnamed, anchorIdl])).toBe('Voting');
        });

        it('should pass over an IDL whose name is not a string', () => {
            const malformed = { ...anchorIdl, metadata: { name: 5, spec: '0.1.0' } } as unknown as SupportedIdl;

            expect(buildProgramName([malformed])).toBeUndefined();
        });

        it('should return undefined when no IDL names the program', () => {
            const unnamed = { instructions: [], metadata: { spec: '0.1.0' } } as unknown as SupportedIdl;
            expect(buildProgramName([unnamed, undefined])).toBeUndefined();
            expect(buildProgramName([])).toBeUndefined();
        });
    });

    describe('resolveErrorName', () => {
        const anchorErrors = {
            errors: [{ code: 6001, msg: 'Slippage exceeded', name: 'SlippageExceeded' }],
        } as unknown as SupportedIdl;
        const codamaErrors = {
            kind: 'rootNode',
            program: { errors: [{ code: 6001, kind: 'errorNode', message: 'Invalid tick', name: 'invalidTick' }] },
            standard: 'codama',
            version: '1.0.0',
        } as unknown as SupportedIdl;

        it('should resolve an error name by code from an IDL that holds only errors', () => {
            expect(buildProgramIdlNames([anchorErrors], VOTING_ADDRESS)?.resolveErrorName?.(6001)).toBe(
                'SlippageExceeded',
            );
            expect(buildProgramIdlNames([codamaErrors], VOTING_ADDRESS)?.resolveErrorName?.(6001)).toBe('InvalidTick');
            expect(buildProgramIdlNames([anchorErrors], VOTING_ADDRESS)?.resolveErrorName?.(7)).toBeUndefined();
            expect(buildProgramIdlNames([anchorIdl], VOTING_ADDRESS)).toMatchObject({ resolveErrorName: undefined });
        });

        it('should take the error name from the first IDL that holds the code', () => {
            const names = buildProgramIdlNames([codamaErrors, anchorErrors], VOTING_ADDRESS);

            expect(names?.resolveErrorName?.(6001)).toBe('InvalidTick');
        });

        it('should resolve an error name from a legacy IDL that converts', () => {
            const [error] = ammV3Legacy.errors;

            expect(
                buildProgramIdlNames([ammV3Legacy as unknown as SupportedIdl], VOTING_ADDRESS)?.resolveErrorName?.(
                    error?.code ?? -1,
                ),
            ).toBe(error?.name);
        });

        it('should give no error name for an error entry that has no name', () => {
            const unnamed = { errors: [{ code: 6001, msg: 'Slippage exceeded' }] } as unknown as SupportedIdl;

            expect(buildProgramIdlNames([unnamed], VOTING_ADDRESS)?.resolveErrorName?.(6001)).toBeUndefined();
        });

        it('should give no error name for an IDL whose errors are malformed', () => {
            const resolve = (errors: unknown): string | undefined =>
                buildProgramIdlNames([{ errors } as unknown as SupportedIdl], VOTING_ADDRESS)?.resolveErrorName?.(6001);

            expect(resolve([null])).toBeUndefined();
            expect(resolve('SlippageExceeded')).toBeUndefined();
        });
    });

    describe('buildProgramIdlNames', () => {
        it('should bundle the program name with the instruction-name resolver', () => {
            const names = buildProgramIdlNames([anchorIdl], VOTING_ADDRESS);
            expect(names?.programName).toBe('Voting');
            expect(names?.resolveInstructionName?.(Uint8Array.from([227, 110, 155, 23, 136, 126, 172, 25]))).toBe(
                'Vote',
            );
        });

        it('should still bundle a program name when no instruction table is usable', () => {
            const nameOnly = {
                instructions: [],
                metadata: { name: 'voting', spec: '0.1.0' },
            } as unknown as SupportedIdl;
            const names = buildProgramIdlNames([nameOnly], VOTING_ADDRESS);
            expect(names?.programName).toBe('Voting');
            expect(names?.resolveInstructionName).toBeUndefined();
        });

        it('should return undefined when no IDL yields a name or a table', () => {
            expect(buildProgramIdlNames([undefined, undefined], VOTING_ADDRESS)).toBeUndefined();
            expect(buildProgramIdlNames([], VOTING_ADDRESS)).toBeUndefined();
        });

        it('should name an instruction of a legacy Anchor IDL by the discriminator its modern IDL lists', () => {
            const legacyIdl = { ...ammV3Legacy, metadata: null } as unknown as SupportedIdl;
            const swapV2 = ammV3Modern.instructions.find(ix => ix.name === 'swap_v2');
            const names = buildProgramIdlNames([undefined, legacyIdl], ammV3Modern.address);
            expect(names?.programName).toBe('Amm V3');
            expect(names?.resolveInstructionName?.(Uint8Array.from(swapV2?.discriminator ?? []))).toBe('Swap V2');
        });

        it('should keep the discriminators and the name of an IDL that has no metadata.spec', () => {
            // The converter does not compute these bytes, so a converted IDL fails the lookup.
            const listedDiscriminator = [1, 2, 3, 4, 5, 6, 7, 8];
            const idlWithoutSpec = {
                instructions: [{ accounts: [], args: [], discriminator: listedDiscriminator, name: 'vote' }],
                metadata: { name: 'voting' },
            } as unknown as SupportedIdl;
            const names = buildProgramIdlNames([idlWithoutSpec], VOTING_ADDRESS);
            expect(names?.programName).toBe('Voting');
            expect(names?.resolveInstructionName?.(Uint8Array.from(listedDiscriminator))).toBe('Vote');
        });

        it('should keep the legacy form of an Anchor IDL that the converter rejects', () => {
            const rejectedIdl = {
                ...ammV3Legacy,
                types: [
                    {
                        name: 'Pair',
                        type: { fields: [{ name: 'pair', type: { tuple: ['u8', 'string'] } }], kind: 'struct' },
                    },
                ],
            } as unknown as SupportedIdl;
            expect(buildProgramIdlNames([rejectedIdl], ammV3Modern.address)).toEqual({
                programName: 'Amm V3',
                resolveErrorName: expect.any(Function),
                resolveInstructionName: undefined,
            });
        });
    });
});
