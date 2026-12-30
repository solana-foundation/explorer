import { gen } from '@__fixtures__/gen';
import type { IdlNames, InspectedTransaction } from '@explorer/entity-inspector';
import { AddressFromString } from '@explorer/parsers';
import { BPF_UPGRADEABLE_LOADER_PROGRAM_ID } from '@features/decode-instruction-bpf-upgradeable-loader';
import { address, getBase58Decoder, type ReadonlyUint8Array } from '@solana/kit';
import { MEMO_PROGRAM_ADDRESS } from '@solana-program/memo';
import { STAKE_PROGRAM_ADDRESS } from '@solana-program/stake';
import {
    getCreateAccountInstructionDataEncoder,
    getTransferSolInstructionDataEncoder,
    getTransferSolWithSeedInstructionDataEncoder,
    SYSTEM_PROGRAM_ADDRESS,
} from '@solana-program/system';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import { Cluster } from '@utils/cluster';
import { describe, expect, it } from 'vitest';

import { decodeInstructionFallback } from '@/app/entity-inspector/server';

import { buildModelInput, findCustomError } from '../model-input';
import type { Label } from '../parse-explanation';

const PAYER = gen.address(1);
const TOKEN_ACCOUNT = gen.address(2);
const MINT = gen.mint(1);
const DESTINATION = gen.address(3);
const PROGRAM = gen.address(4);
const MEMO_TEXT = 'claim at evil.example';

const TOKEN_LABEL: Label = { source: 'explorer', text: 'Token Program' };
const OPTIONS = {
    cluster: Cluster.Mainnet,
    errorName: undefined,
    getLabel: (address: string) => (address === TOKEN_PROGRAM_ADDRESS ? TOKEN_LABEL : undefined),
    maxBytes: 24_000,
};

function inspected(logMessages: string[] = []): InspectedTransaction {
    const keys = [PAYER, TOKEN_ACCOUNT, MINT, TOKEN_PROGRAM_ADDRESS, MEMO_PROGRAM_ADDRESS];
    return {
        balanceChanges: [
            { account: PAYER, asset: 'sol', delta: '-0.000005' },
            { account: TOKEN_ACCOUNT, asset: 'token', delta: '-270.363287', mint: MINT, owner: PAYER },
        ],
        hasIdlFailure: false,
        hasSignatureStatus: true,
        hasTokenBalances: true,
        hasUnreadableIdl: false,
        idlNames: new Map(),
        payload: {
            entity: {
                accounts: keys.map(address => ({
                    address,
                    signer: address === PAYER,
                    source: 'static',
                    writable: true,
                })),
                block_time: 1,
                compute_units_consumed: 14_677,
                confirmation_status: 'finalized',
                confirmations: 'max',
                error: null,
                fee_lamports: 5000,
                instructions: [
                    {
                        accounts: [TOKEN_ACCOUNT, MINT, DESTINATION, PAYER],
                        data: '3Bxs',
                        decoded: {
                            accounts: { authority: PAYER, destination: DESTINATION, mint: MINT, source: TOKEN_ACCOUNT },
                            info: { amount: '270363287', decimals: 6, discriminator: 12 },
                            type: 'Transfer Checked',
                            ui_amount: '270.363287',
                        },
                        inner_instructions: [],
                        program_id: TOKEN_PROGRAM_ADDRESS,
                        source: 'idl',
                    },
                    {
                        accounts: [PAYER],
                        data: getBase58Decoder().decode(new TextEncoder().encode(MEMO_TEXT)),
                        decoded: { info: { memo: MEMO_TEXT }, type: 'memo' },
                        inner_instructions: [],
                        program_id: MEMO_PROGRAM_ADDRESS,
                        source: 'bundled',
                    },
                ],
                kind: 'transaction',
                log_messages: logMessages,
                recent_blockhash: 'GHtXQBbU',
                signature: 'signature',
                signers: [PAYER],
                slot: 1,
                status: 'success',
                transaction_version: 'legacy',
            },
        },
    };
}

describe('buildModelInput', () => {
    it('should hold a reference in place of each address, and point each reference at its address', () => {
        const { context, input } = buildModelInput(inspected(), OPTIONS);

        expect(findAddresses(input)).toEqual([]);
        expect(JSON.parse(input ?? '')).toMatchObject({
            amounts: ['@m0 = 0.000005', '@m1 = 270.363287', '@m2 = 270.363287'],
            balance_changes: [
                { account: '@a0', amount: '@m0', asset: 'SOL', change: 'decrease' },
                { account: '@a1', amount: '@m1', change: 'decrease', mint: '@a2', owner: '@a0' },
            ],
            instructions: [{ amount: '@m2', number: 1, program: '@a3', roles: { destination: '@a5' } }, { number: 2 }],
            labels: { '@a3': 'Token Program' },
            signers: ['@a0'],
            status: 'success',
        });
        expect(context.accounts[5]).toBe(DESTINATION);
        expect(context.amounts).toEqual([
            { amount: '0.000005', asset: 'sol' },
            { amount: '270.363287', asset: 'token', mint: MINT },
            { amount: '270.363287', asset: 'token', mint: MINT },
        ]);
        expect(context).toMatchObject({ failed: false, instructionCount: 2, labels: [TOKEN_LABEL] });
    });

    it('should mark a positive balance change as an increase', () => {
        const transaction = inspected();
        transaction.balanceChanges = [{ account: PAYER, asset: 'sol', delta: '0.5' }];

        const { input } = buildModelInput(transaction, OPTIONS);

        expect(JSON.parse(input ?? '').balance_changes).toEqual([
            { account: '@a0', amount: '@m0', asset: 'SOL', change: 'increase' },
        ]);
    });

    it('should give getLabel the name that the decoder gives a program', () => {
        const transaction = inspected();
        const [transfer] = transaction.payload.entity.instructions;
        if (transfer?.decoded) transfer.decoded.program = 'spl_token';

        const { input } = buildModelInput(transaction, {
            ...OPTIONS,
            getLabel: labelByProgramName,
        });

        expect(JSON.parse(input ?? '').labels).toEqual({ '@a3': 'spl_token' });
    });

    it.each([
        ['the program name when its IDL does not name the instruction', undefined, {}],
        ['both names when its IDL names the instruction', 'Mint V2', { type: 'Mint V2' }],
    ])('should hold %s, for an instruction that did not decode', (_case, instructionName, expected) => {
        const { input } = buildModelInput(
            undecoded(PROGRAM, [1], { instructionName: () => instructionName, programName: () => 'Bubblegum' }),
            { ...OPTIONS, getLabel: labelByProgramName },
        );

        const { instructions, labels } = JSON.parse(input ?? '');
        expect(instructions).toEqual([{ accounts: ['@a0'], inner: [], number: 1, program: '@a5', ...expected }]);
        expect(labels).toEqual({ '@a5': 'Bubblegum' });
    });

    it('should name an instruction of a native program that did not decode and has no IDL', () => {
        const { input } = buildModelInput(undecoded(STAKE_PROGRAM_ADDRESS, [4, 0, 0, 0]), OPTIONS);

        expect(JSON.parse(input ?? '')).toMatchObject({ instructions: [{ type: 'Withdraw' }] });
    });

    it('should drop a name in an IDL that is not a name', () => {
        const names = { instructionName: () => MEMO_TEXT, programName: () => MEMO_TEXT };

        const { input } = buildModelInput(undecoded(PROGRAM, [1], names), {
            ...OPTIONS,
            getLabel: labelByProgramName,
        });

        expect(input).toBeDefined();
        expect(input).not.toContain('evil.example');
    });

    it('should hold a reference in place of an address that an instruction argument holds', () => {
        const transaction = inspected();
        const [transfer] = transaction.payload.entity.instructions;
        if (transfer?.decoded) transfer.decoded.info = { newAuthority: DESTINATION };

        const { input } = buildModelInput(transaction, OPTIONS);

        expect(JSON.parse(input ?? '')).toMatchObject({ instructions: [{ info: { newAuthority: '@a5' } }, {}] });
    });

    it.each([
        ['name the buffer that a loader instruction creates', [0, 0, 0, 0], { authority: '@a0', buffer: '@a1' }],
        // The offset and the length of the bytes follow the number of the instruction.
        [
            'name the buffer of a loader write',
            [1, ...Array.from({ length: 15 }, () => 0)],
            { authority: '@a0', buffer: '@a1' },
        ],
        // The account of this instruction can also be the data of a program.
        ['name no buffer for a change of the loader authority', [4, 0, 0, 0], undefined],
    ])('should %s', (_case, bytes, roles) => {
        const transaction = inspected();
        const accounts = [TOKEN_ACCOUNT, PAYER];
        const data = getBase58Decoder().decode(Uint8Array.from(bytes));
        const decoded = decodeInstructionFallback({
            accounts: accounts.map(address => ({ address, signer: false, writable: true })),
            data,
            programId: BPF_UPGRADEABLE_LOADER_PROGRAM_ID,
        });
        if (!decoded) throw new Error('The loader instruction did not decode');
        transaction.payload.entity.instructions = [
            {
                accounts,
                data,
                decoded,
                inner_instructions: [],
                program_id: BPF_UPGRADEABLE_LOADER_PROGRAM_ID,
                source: 'bundled',
            },
        ];

        const { input } = buildModelInput(transaction, OPTIONS);

        const [instruction] = JSON.parse(input ?? '').instructions;
        expect(instruction.accounts).toEqual(['@a1', '@a0']);
        expect(instruction.roles).toEqual(roles);
    });

    it('should hold references in place of the addresses and the amount of an inner instruction', () => {
        const transaction = inspected();
        const [transfer] = transaction.payload.entity.instructions;
        transfer?.inner_instructions.push({
            accounts: [TOKEN_ACCOUNT, MINT, DESTINATION, PAYER],
            data: '3Bxs',
            decoded: {
                accounts: { authority: PAYER, destination: DESTINATION, mint: MINT, source: TOKEN_ACCOUNT },
                info: { amount: '1000000', decimals: 6 },
                type: 'Transfer Checked',
                ui_amount: '1',
            },
            program_id: TOKEN_PROGRAM_ADDRESS,
            source: 'idl',
        });

        const { context, input } = buildModelInput(transaction, OPTIONS);

        expect(findAddresses(input)).toEqual([]);
        expect(JSON.parse(input ?? '')).toMatchObject({
            instructions: [{ inner: [{ accounts: ['@a1', '@a2', '@a5', '@a0'], amount: '@m3', program: '@a3' }] }, {}],
        });
        expect(context.amounts[3]).toEqual({ amount: '1', asset: 'token', mint: MINT });
    });

    it.each([
        ['a transfer', getTransferSolInstructionDataEncoder().encode({ amount: 1_500_000_000n })],
        [
            'a transfer with a seed',
            getTransferSolWithSeedInstructionDataEncoder().encode({
                amount: 1_500_000_000n,
                fromOwner: address(PROGRAM),
                fromSeed: 'seed',
            }),
        ],
    ])('should reference the SOL amount of %s that failed', (_case, data) => {
        const { context, input } = buildModelInput(failedSystemInstruction(data), OPTIONS);

        expect(JSON.parse(input ?? '')).toMatchObject({ amounts: ['@m0 = 1.5'], instructions: [{ amount: '@m0' }] });
        expect(context.amounts).toEqual([{ amount: '1.5', asset: 'sol' }]);
    });

    it('should reference no amount for the rent deposit of a new account', () => {
        const data = getCreateAccountInstructionDataEncoder().encode({
            lamports: 1_500_000_000n,
            programAddress: address(PROGRAM),
            space: 165n,
        });

        expect(buildModelInput(failedSystemInstruction(data), OPTIONS).context.amounts).toEqual([]);
    });

    it.each([
        ['at most 100 names that a program chose', 'idl', 100],
        ['every name of a bundled decoder', 'bundled', 120],
    ] as const)('should hold %s', (_case, source, count) => {
        const transaction = inspected();
        const [transfer] = transaction.payload.entity.instructions;
        const info = Object.fromEntries(Array.from({ length: 120 }, (_, index) => [`field_${index}`, 1]));
        transaction.payload.entity.instructions = transfer
            ? [{ ...transfer, decoded: { info, type: '' }, source }]
            : [];

        const { input } = buildModelInput(transaction, OPTIONS);

        expect(Object.keys(JSON.parse(input ?? '').instructions[0].info)).toHaveLength(count);
    });

    it('should serialize an instruction field that the RPC client decodes as a bigint', () => {
        const transaction = inspected();
        const [transfer] = transaction.payload.entity.instructions;
        if (transfer?.decoded) transfer.decoded.info = { lamports: 5_000_000_000n };

        const { input } = buildModelInput(transaction, OPTIONS);

        expect(JSON.parse(input ?? '')).toMatchObject({ instructions: [{ info: { lamports: '5000000000' } }, {}] });
    });

    it('should hold the byte length of a memo and not its text', () => {
        const { input } = buildModelInput(inspected(), OPTIONS);

        expect(input).not.toContain('evil.example');
        expect(JSON.parse(input ?? '')).toMatchObject({ instructions: [{}, { memo_bytes: 21 }] });
    });

    it('should hold no text that the sender wrote to a log or to an argument', () => {
        const transaction = failed([
            `Program ${TOKEN_PROGRAM_ADDRESS} invoke [1]`,
            `Program log: ${MEMO_TEXT}`,
            `Program ${TOKEN_PROGRAM_ADDRESS} failed: custom program error: 0x1771`,
        ]);
        const [transfer] = transaction.payload.entity.instructions;
        if (transfer?.decoded) transfer.decoded.info = { amount: 5, name: MEMO_TEXT };

        const { input } = buildModelInput(transaction, OPTIONS);

        expect(input).not.toContain('evil.example');
        expect(JSON.parse(input ?? '')).toMatchObject({
            failure_events: [{ cause: { code: 6001, kind: 'custom' }, event: 'failed', program: '@a3' }],
            instructions: [{ info: { amount: '5', name: '<text omitted>' } }, {}],
        });
    });

    it('should hold the name of an Anchor error, and label it as a name that its program chose', () => {
        const { context, input } = buildModelInput(
            failed([
                `Program ${TOKEN_PROGRAM_ADDRESS} invoke [1]`,
                'Program log: AnchorError occurred. Error Code: Slippage6001. Error Number: 6001. Error Message: x.',
                `Program ${TOKEN_PROGRAM_ADDRESS} failed: custom program error: 0x1771`,
            ]),
            OPTIONS,
        );

        expect(JSON.parse(input ?? '').failure_events[0]).toEqual({
            code: 6001,
            event: 'anchor-error',
            name: 'Slippage6001',
            program: '@a3',
        });
        expect(context.labels).toContainEqual({ source: 'program', text: 'Slippage6001' });
    });

    it('should drop a program, instruction, or error name that is not a name', () => {
        const transaction = failed();
        const [transfer] = transaction.payload.entity.instructions;
        if (transfer?.decoded) Object.assign(transfer.decoded, { program: MEMO_TEXT, type: MEMO_TEXT });

        const { input } = buildModelInput(transaction, {
            ...OPTIONS,
            errorName: MEMO_TEXT,
            getLabel: labelByProgramName,
        });

        expect(input).not.toContain('evil.example');
    });

    it('should hold the known message that a token program logs for its failure', () => {
        const { input } = buildModelInput(
            failed([
                `Program ${TOKEN_PROGRAM_ADDRESS} invoke [1]`,
                'Program log: Error: insufficient funds',
                `Program ${TOKEN_PROGRAM_ADDRESS} failed: custom program error: 0x1`,
            ]),
            OPTIONS,
        );

        expect(JSON.parse(input ?? '').failure_events[0]).toEqual({
            event: 'known-error',
            message: 'insufficient funds',
            program: '@a3',
        });
    });

    it('should give no input for a transaction that is over the cap', () => {
        expect(buildModelInput(inspected(), { ...OPTIONS, maxBytes: 100 }).input).toBeUndefined();
    });

    it('should hold the number of the failed instruction and the error name, and label the name as one that its program chose', () => {
        const { context, input = '' } = buildModelInput(failed(), { ...OPTIONS, errorName: 'Error6001' });

        expect(JSON.parse(input)).toMatchObject({
            error_name: 'Error6001',
            failed_instruction: 1,
            status: 'failed',
        });
        expect(context).toMatchObject({ customErrorCode: 6001, failed: true });
        expect(context.labels).toContainEqual({ source: 'program', text: 'Error6001' });
    });

    it('should hold no error name when no IDL names the error code', () => {
        expect(JSON.parse(buildModelInput(failed(), OPTIONS).input ?? '')).not.toHaveProperty('error_name');
    });

    it('should omit text that is not a name from the error', () => {
        const transaction = failed();
        Object.assign(transaction.payload.entity, { error: { InstructionError: [0n, { BorshIoError: MEMO_TEXT }] } });

        expect(JSON.parse(buildModelInput(transaction, OPTIONS).input ?? '').error).toEqual({
            InstructionError: ['0', { BorshIoError: '<text omitted>' }],
        });
    });

    it('should hold the name of a built-in error', () => {
        const transaction = failed();
        transaction.payload.entity.error = { InstructionError: [0n, 'InvalidAccountData'] };

        expect(JSON.parse(buildModelInput(transaction, OPTIONS).input ?? '')).toMatchObject({
            error: { InstructionError: ['0', 'InvalidAccountData'] },
        });
    });
});

describe('findCustomError', () => {
    it('should give the custom code and the program that the logs report as failed', () => {
        const logs = [
            `Program ${TOKEN_PROGRAM_ADDRESS} invoke [1]`,
            `Program ${TOKEN_PROGRAM_ADDRESS} failed: custom program error: 0x1771`,
        ];

        expect(findCustomError(failed(logs))).toEqual({ code: 6001, programAddress: TOKEN_PROGRAM_ADDRESS });
    });

    it('should give nothing when the logs do not name the failed program', () => {
        expect(findCustomError(failed())).toBeUndefined();
    });

    it('should give nothing for an error that is not a custom code', () => {
        const transaction = failed([
            `Program ${TOKEN_PROGRAM_ADDRESS} invoke [1]`,
            `Program ${TOKEN_PROGRAM_ADDRESS} failed: x`,
        ]);
        transaction.payload.entity.error = { InstructionError: [0n, 'InvalidAccountData'] };

        expect(findCustomError(transaction)).toBeUndefined();
    });
});

function findAddresses(input = ''): string[] {
    const addresses: string[] = [];
    JSON.parse(input, (_key, value: unknown) => {
        if (AddressFromString.is(value)) addresses.push(value);
        return value;
    });
    return addresses;
}

function labelByProgramName(_address: string, programName: string | undefined): Label | undefined {
    return programName === undefined ? undefined : { source: 'program', text: programName };
}

function undecoded(programAddress: string, data: number[], idlNames?: IdlNames): InspectedTransaction {
    const transaction = inspected();
    transaction.payload.entity.instructions = [
        {
            accounts: [PAYER],
            data: getBase58Decoder().decode(new Uint8Array(data)),
            inner_instructions: [],
            program_id: programAddress,
            source: 'raw',
        },
    ];
    return { ...transaction, idlNames: new Map(idlNames && [[programAddress, idlNames]]) };
}

function failedSystemInstruction(data: ReadonlyUint8Array): InspectedTransaction {
    const transaction = failed();
    transaction.payload.entity.instructions = [
        {
            accounts: [PAYER, DESTINATION],
            data: getBase58Decoder().decode(data),
            decoded: { info: {}, type: 'System instruction' },
            inner_instructions: [],
            program_id: SYSTEM_PROGRAM_ADDRESS,
            source: 'idl',
        },
    ];
    return { ...transaction, balanceChanges: [] };
}

function failed(logMessages: string[] = []): InspectedTransaction {
    const transaction = inspected(logMessages);
    transaction.payload.entity = {
        ...transaction.payload.entity,
        error: { InstructionError: [0n, { Custom: 6001n }] },
        status: 'failed',
    };
    return transaction;
}
