import { gen } from '@__fixtures__/gen';
import type { ProgramIdlNames } from '@entities/idl';
import type { NamedInstruction, TransactionWithMeta } from '@entities/transaction-data';
import { ComputeBudgetProgram, PublicKey, SystemProgram } from '@solana/web3.js';
import { describe, expect, it } from 'vitest';

import { getOutcomeSummary, type OutcomeChange, type OutcomeSummary, toOutcomeClass } from '../outcome-summary';

const PAYER = gen.publicKey(1);
const SECOND_SIGNER = gen.publicKey(2);
const OTHER = gen.publicKey(3);
const TOKEN_ACCOUNT_A = gen.publicKey(4);
const TOKEN_ACCOUNT_B = gen.publicKey(5);
const MINT = gen.mint(1);
const AMM = gen.publicKey(7);
const CALLED = gen.publicKey(8);
const FEE = 5000;

const BUY: NamedInstruction = { data: undefined, name: 'Buy', programId: AMM, programName: 'Pump.fun AMM' };
const UNNAMED: NamedInstruction = { data: undefined, name: undefined, programId: CALLED, programName: undefined };
const SET_LIMIT: NamedInstruction = {
    data: undefined,
    name: 'Set Compute Unit Limit',
    programId: ComputeBudgetProgram.programId,
    programName: 'Compute Budget Program',
};
const NO_IDL_NAMES = new Map<string, ProgramIdlNames>();

describe('getOutcomeSummary', () => {
    describe('kind', () => {
        it('should be failed for a failed transaction that moved a token balance of the fee payer', () => {
            const transactionWithMeta = transaction({
                tokens: [{ account: TOKEN_ACCOUNT_A, owner: PAYER, post: 0n, pre: 5n }],
            });

            const outcome = getOutcomeSummary({
                err: { InstructionError: [1, 'InvalidArgument'] },
                idlNames: NO_IDL_NAMES,
                instructions: [SET_LIMIT, BUY],
                transactionWithMeta,
            });

            expect(outcome).toEqual({
                cause: {
                    index: 1,
                    instruction: BUY,
                    kind: 'builtin-instruction-error',
                    message: 'invalid program argument',
                },
                kind: 'failed',
            });
        });

        it('should be unknown for a successful transaction with no details', () => {
            expect(outcomeOf({ transactionWithMeta: undefined })).toEqual({ kind: 'unknown' });
        });

        it('should be unknown for a transaction with no instruction and no balance change', () => {
            expect(outcomeOf({ instructions: [], transactionWithMeta: transaction() })).toEqual({ kind: 'unknown' });
        });

        it('should state the instruction number and the code of a failed transaction with no details', () => {
            const outcome = outcomeOf({
                err: { InstructionError: [2, { Custom: 6040 }] },
                instructions: [],
                transactionWithMeta: undefined,
            });

            expect(outcome).toEqual({
                cause: { code: 6040, index: 2, instruction: undefined, kind: 'program-error-code' },
                kind: 'failed',
            });
        });
    });

    describe('failed cause', () => {
        it('should name an error that is not an instruction error', () => {
            expect(causeOf({ err: 'AccountInUse' })).toEqual({
                account: undefined,
                kind: 'transaction-error',
                name: 'AccountInUse',
            });
            expect(causeOf({ err: { DuplicateInstruction: 2 } })).toMatchObject({ name: 'DuplicateInstruction: 2' });
            expect(causeOf({ err: { InstructionError: [0] } as never })).toMatchObject({
                kind: 'transaction-error',
                name: 'InstructionError',
            });
        });

        it('should hold the account of InsufficientFundsForRent, as an index when no details exist', () => {
            const err = { InsufficientFundsForRent: { account_index: 1 } };

            expect(causeOf({ err, transactionWithMeta: transaction() })).toEqual({
                account: { address: OTHER, kind: 'address' },
                kind: 'transaction-error',
                name: 'InsufficientFundsForRent',
            });
            expect(causeOf({ err, transactionWithMeta: undefined })).toMatchObject({
                account: { index: 1, kind: 'index' },
            });
        });

        it('should hold no account when the account index is not an unsigned integer', () => {
            expect(causeOf({ err: { InsufficientFundsForRent: { account_index: null } } })).toEqual({
                account: undefined,
                kind: 'transaction-error',
                name: 'InsufficientFundsForRent',
            });
            expect(causeOf({ err: { InsufficientFundsForRent: { account_index: -1 } } })).toMatchObject({
                account: undefined,
            });
        });

        it('should state the error name of a built-in instruction error that has no message', () => {
            const cause = causeOf({ err: { InstructionError: [0, 'BuiltinProgramsMustConsumeComputeUnits'] } });

            expect(cause).toMatchObject({
                kind: 'builtin-instruction-error',
                message: 'BuiltinProgramsMustConsumeComputeUnits',
            });
        });

        it('should take the name and the message from the AnchorError line of the same code, before the IDL name', () => {
            const cause = causeOf({
                err: { InstructionError: [0, { Custom: 6040 }] },
                idlNames: new Map([[AMM.toBase58(), errorNames({ 6040: 'NameFromIdl' })]]),
                transactionWithMeta: transaction({ logs: failedLogs(ANCHOR_ERROR_6040) }),
            });

            expect(cause).toEqual({
                index: 0,
                instruction: BUY,
                kind: 'program-error-named',
                message: 'buy: slippage - would buy less tokens than expected min_base_amount_out.',
                name: 'BuySlippageBelowMinBaseAmountOut',
            });
        });

        it('should ignore an AnchorError line of another code', () => {
            const cause = causeOf({
                err: { InstructionError: [0, { Custom: 7 }] },
                transactionWithMeta: transaction({ logs: failedLogs(ANCHOR_ERROR_6040) }),
            });

            expect(cause).toMatchObject({ code: 7, kind: 'program-error-code' });
        });

        it.each([
            ['a program that succeeded', [`Program ${CALLED.toBase58()} success`, ...failedLogs()]],
            ['a program that truncated logs do not show as failed', ['Log truncated']],
        ])('should ignore an AnchorError line of %s', (_case, lines) => {
            const cause = causeOf({
                err: { InstructionError: [0, { Custom: 6040 }] },
                transactionWithMeta: transaction({
                    logs: [`Program ${CALLED.toBase58()} invoke [1]`, ANCHOR_ERROR_6040, ...lines],
                }),
            });

            expect(cause).toMatchObject({ code: 6040, kind: 'program-error-code' });
        });

        it('should name a custom code from the IDL of the failed program, not of the top-level program', () => {
            const cause = causeOf({
                err: { InstructionError: [0, { Custom: 6001 }] },
                idlNames: new Map([
                    [AMM.toBase58(), errorNames({ 6001: 'SlippageExceeded' })],
                    [CALLED.toBase58(), errorNames({ 6001: 'InvalidTick' })],
                ]),
                transactionWithMeta: transaction({
                    logs: [
                        `Program ${AMM.toBase58()} invoke [1]`,
                        `Program ${CALLED.toBase58()} invoke [2]`,
                        `Program ${CALLED.toBase58()} failed: custom program error: 0x1771`,
                        `Program ${AMM.toBase58()} failed: custom program error: 0x1771`,
                    ],
                }),
            });

            expect(cause).toMatchObject({ kind: 'program-error-named', message: undefined, name: 'InvalidTick' });
        });

        it('should keep the code when no log line names the failed program', () => {
            const cause = causeOf({
                err: { InstructionError: [0, { Custom: 6001 }] },
                idlNames: new Map([[AMM.toBase58(), errorNames({ 6001: 'SlippageExceeded' })]]),
                transactionWithMeta: transaction({ logs: [`Program ${AMM.toBase58()} invoke [1]`] }),
            });

            expect(cause).toMatchObject({ code: 6001, kind: 'program-error-code' });
        });
    });

    describe('balance change', () => {
        it.each(['legacy', 1] as const)(
            'should state the SOL paid beyond the fee and the token received at version %s',
            version => {
                const outcome = outcomeOf({
                    transactionWithMeta: transaction({
                        lamports: [{ post: 1_000_000_000 - 42_665 - FEE, pre: 1_000_000_000 }],
                        tokens: [{ account: TOKEN_ACCOUNT_A, owner: PAYER, post: 270_363_287n }],
                        version,
                    }),
                });

                expect(outcome).toEqual({
                    instructions: [BUY],
                    kind: 'balance-change',
                    paid: [{ delta: -42_665n, kind: 'sol' }],
                    received: [
                        {
                            balances: [{ postAmount: 270_363_287n, preAmount: 0n }],
                            decimals: 6,
                            kind: 'token',
                            mint: MINT,
                        },
                    ],
                    subject: PAYER,
                });
            },
        );

        it.each(['preTokenBalances', 'postTokenBalances'] as const)(
            'should be calls when the RPC gives no %s, which could hide what the payer received',
            list => {
                const transactionWithMeta = transaction({ lamports: [{ post: 1, pre: 1_000_000_000 }] });
                delete transactionWithMeta.meta?.[list];

                expect(outcomeOf({ transactionWithMeta })).toEqual({ instructions: [BUY], kind: 'calls' });
            },
        );

        it('should group two token accounts of one mint into one paid amount', () => {
            const outcome = outcomeOf({
                transactionWithMeta: transaction({
                    tokens: [
                        { account: TOKEN_ACCOUNT_A, owner: PAYER, post: 5n, pre: 10n },
                        { account: TOKEN_ACCOUNT_B, owner: PAYER, post: 1n, pre: 3n },
                    ],
                }),
            });

            expect(outcome).toMatchObject({
                paid: [
                    {
                        balances: [
                            { postAmount: 5n, preAmount: 10n },
                            { postAmount: 1n, preAmount: 3n },
                        ],
                        decimals: 6,
                        kind: 'token',
                        mint: MINT,
                    },
                ],
                received: [],
            });
        });

        it('should be calls for a move between two token accounts of the fee payer', () => {
            const outcome = outcomeOf({
                transactionWithMeta: transaction({
                    tokens: [
                        { account: TOKEN_ACCOUNT_A, owner: PAYER, post: 0n, pre: 3n },
                        { account: TOKEN_ACCOUNT_B, owner: PAYER, post: 3n, pre: 0n },
                    ],
                }),
            });

            expect(outcome).toEqual({ instructions: [BUY], kind: 'calls' });
        });

        it('should take the second signer as the subject when the fee payer paid the fee only', () => {
            const outcome = outcomeOf({
                transactionWithMeta: transaction({
                    lamports: [
                        { post: 1_000_000_000 - FEE, pre: 1_000_000_000 },
                        { post: 2_000_000, pre: 2_000_000 },
                    ],
                    signers: [PAYER, SECOND_SIGNER],
                    tokens: [{ account: TOKEN_ACCOUNT_A, owner: SECOND_SIGNER, post: 0n, pre: 10n }],
                }),
            });

            expect(outcome).toMatchObject({
                paid: [{ balances: [{ postAmount: 0n, preAmount: 10n }], kind: 'token', mint: MINT }],
                received: [],
                subject: SECOND_SIGNER,
            });
        });

        it('should count a closed token account by the owner of its pre balance', () => {
            const outcome = outcomeOf({
                transactionWithMeta: transaction({
                    tokens: [{ account: TOKEN_ACCOUNT_A, owner: PAYER, pre: 4n }],
                }),
            });

            expect(outcome).toMatchObject({
                paid: [{ balances: [{ postAmount: 0n, preAmount: 4n }], kind: 'token', mint: MINT }],
            });
        });

        it('should count the pre amount for the old owner and the post amount for the new owner', () => {
            const outcome = outcomeOf({
                transactionWithMeta: transaction({
                    lamports: [
                        { post: 1_000_000_000 - FEE, pre: 1_000_000_000 },
                        { post: 2_000_000, pre: 2_000_000 },
                    ],
                    signers: [PAYER, SECOND_SIGNER],
                    tokens: [{ account: TOKEN_ACCOUNT_A, owner: SECOND_SIGNER, post: 6n, pre: 10n, preOwner: PAYER }],
                }),
            });

            expect(outcome).toMatchObject({
                paid: [{ balances: [{ postAmount: 0n, preAmount: 10n }], kind: 'token', mint: MINT }],
                received: [],
                subject: PAYER,
            });
        });

        it('should count the post amount for a signer that becomes the owner', () => {
            const outcome = outcomeOf({
                transactionWithMeta: transaction({
                    tokens: [{ account: TOKEN_ACCOUNT_A, owner: PAYER, post: 6n, pre: 10n, preOwner: OTHER }],
                }),
            });

            expect(outcome).toMatchObject({
                paid: [],
                received: [{ balances: [{ postAmount: 6n, preAmount: 0n }], kind: 'token', mint: MINT }],
            });
        });

        it('should not count a change of an account that no signer owns', () => {
            const outcome = outcomeOf({
                transactionWithMeta: transaction({
                    lamports: [
                        { post: 1_000_000_000 - FEE, pre: 1_000_000_000 },
                        { post: 2_000_000, pre: 1_000_000 },
                    ],
                    tokens: [
                        { account: TOKEN_ACCOUNT_A, owner: OTHER, post: 9n, pre: 1n },
                        { account: TOKEN_ACCOUNT_B, owner: undefined, post: 9n, pre: 1n },
                    ],
                }),
            });

            expect(outcome.kind).toBe('calls');
        });
    });

    describe('instructions', () => {
        it('should omit Compute Budget when the transaction holds another instruction', () => {
            const outcome = outcomeOf({ instructions: [SET_LIMIT, BUY, UNNAMED], transactionWithMeta: transaction() });

            expect(outcome).toEqual({ instructions: [BUY, UNNAMED], kind: 'calls' });
        });

        it('should keep Compute Budget when it is the only program', () => {
            const outcome = outcomeOf({ instructions: [SET_LIMIT], transactionWithMeta: transaction() });

            expect(outcome).toEqual({ instructions: [SET_LIMIT], kind: 'calls' });
        });
    });
});

describe('toOutcomeClass', () => {
    const paid: [OutcomeChange] = [{ delta: -1n, kind: 'sol' }];
    const received: [OutcomeChange] = [{ delta: 1n, kind: 'sol' }];

    it.each<[string, OutcomeSummary]>([
        [
            'transaction-error',
            { cause: { account: undefined, kind: 'transaction-error', name: 'AccountInUse' }, kind: 'failed' },
        ],
        [
            'program-error-code',
            { cause: { code: 7, index: 0, instruction: undefined, kind: 'program-error-code' }, kind: 'failed' },
        ],
        ['paid-and-received', { instructions: [], kind: 'balance-change', paid, received, subject: PAYER }],
        ['paid', { instructions: [], kind: 'balance-change', paid, received: [], subject: PAYER }],
        ['received', { instructions: [], kind: 'balance-change', paid: [], received, subject: PAYER }],
        ['calls-named', { instructions: [UNNAMED, BUY], kind: 'calls' }],
        ['calls-unnamed', { instructions: [UNNAMED], kind: 'calls' }],
        ['unknown', { kind: 'unknown' }],
    ])('should be %s', (outcomeClass, outcome) => {
        expect(toOutcomeClass(outcome)).toBe(outcomeClass);
    });
});

const ANCHOR_ERROR_6040 =
    'Program log: AnchorError thrown in programs/pump-amm/src/instructions/buy.rs:258. Error Code: BuySlippageBelowMinBaseAmountOut. Error Number: 6040. Error Message: buy: slippage - would buy less tokens than expected min_base_amount_out.';

function failedLogs(...lines: string[]): string[] {
    const program = AMM.toBase58();
    return [`Program ${program} invoke [1]`, ...lines, `Program ${program} failed: custom program error: 0x1798`];
}

function outcomeOf(input: Partial<Parameters<typeof getOutcomeSummary>[0]>): OutcomeSummary {
    return getOutcomeSummary({
        err: null,
        idlNames: NO_IDL_NAMES,
        instructions: [BUY],
        transactionWithMeta: undefined,
        ...input,
    });
}

function causeOf(input: Partial<Parameters<typeof getOutcomeSummary>[0]>) {
    const outcome = outcomeOf({ transactionWithMeta: transaction(), ...input });
    if (outcome.kind !== 'failed') throw new Error(`expected a failed outcome, got ${outcome.kind}`);
    return outcome.cause;
}

function errorNames(namesByCode: Record<number, string>): ProgramIdlNames {
    return { programName: undefined, resolveErrorName: code => namesByCode[code], resolveInstructionName: undefined };
}

type TokenAccountFixture = {
    account: PublicKey;
    owner: PublicKey | undefined;
    pre?: bigint;
    post?: bigint;
    preOwner?: PublicKey;
};

function transaction({
    signers = [PAYER],
    lamports = [{ post: 1_000_000_000 - FEE, pre: 1_000_000_000 }],
    tokens = [],
    logs = [],
    version = 0,
}: {
    signers?: PublicKey[];
    lamports?: { pre: number; post: number }[];
    tokens?: TokenAccountFixture[];
    logs?: string[];
    version?: TransactionWithMeta['version'];
} = {}): TransactionWithMeta {
    const firstTokenIndex = signers.length + 1;
    const tokenBalances = (side: 'pre' | 'post') =>
        tokens.flatMap(({ owner, preOwner, [side]: amount }, i) =>
            amount === undefined
                ? []
                : [
                      {
                          accountIndex: firstTokenIndex + i,
                          mint: MINT,
                          owner: (side === 'pre' && preOwner ? preOwner : owner)?.toBase58(),
                          tokenAmount: { amount, decimals: 6 },
                      },
                  ],
        );

    return {
        meta: {
            err: null,
            fee: FEE,
            logMessages: logs,
            postBalances: lamports.map(({ post }) => post),
            postTokenBalances: tokenBalances('post'),
            preBalances: lamports.map(({ pre }) => pre),
            preTokenBalances: tokenBalances('pre'),
        },
        slot: 1,
        transaction: {
            message: {
                accountKeys: [
                    ...signers.map(pubkey => ({ pubkey, signer: true, writable: true })),
                    ...[OTHER, ...tokens.map(({ account }) => account)].map(pubkey => ({
                        pubkey,
                        signer: false,
                        writable: true,
                    })),
                ],
                instructions: [{ accounts: [], data: '', programId: SystemProgram.programId }],
                recentBlockhash: gen.blockhash(),
            },
            signatures: ['sig'],
        },
        version,
    };
}
