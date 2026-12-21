import { DEFAULT_SIGNATURE } from '@__fixtures__/gen';
import type { TransactionWithMeta } from '@entities/transaction-data';
import type { RawTransaction } from '@entities/transaction-data';
import {
    createV1TransactionBytes,
    createV2TransactionBytes,
    createWeb3TransactionBytes,
} from '@entities/transaction-data/__fixtures__/wire-transactions';
import {
    decodeWireTransaction,
    fromRpcTransaction,
    SIGNATURE_SCHEME,
    toV1MessageBytes,
} from '@explorer/parsers/transaction';
import { PublicKey, SystemProgram, TransactionMessage, VersionedMessage } from '@solana/web3.js';
import { LEGACY_MEMO_PROGRAM_ADDRESS_V1 } from '@solana-program/memo';
import {
    mockParsedTransactionDetails,
    mockRawTransactionDetails,
    mockTransactionStatus,
} from '@storybook-config/__fixtures__/transactions';

import { toBase64 } from '@/app/shared/lib/bytes';

export { DEFAULT_SIGNATURE };

export const FEE_PAYER = new PublicKey('9noXzpXnkyEcKF3AeXqUHTdR59V5uvrRBUZ9bwfQwxNq');
export const RECIPIENT = new PublicKey('GsbwXfJraMomNxBcpR3DBr9yoWR2PmN93PEaYJz7MSTN');
export const TOKEN_ACCOUNT = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
export const TOKEN_MINT = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');

export const MOCK_STATUS = mockTransactionStatus();
export const MOCK_FAILED_STATUS = mockTransactionStatus({ err: { InstructionError: [0, 'GenericError'] } });

const BASE_TX = {
    blockTime: 1_716_000_000,
    meta: {
        // A System transfer consumes 150 units, and `costUnits` is the *executed* cost, so it has to
        // contain them. The pair is what mainnet reports for a single-signer transfer.
        computeUnitsConsumed: 150,
        costUnits: 1481,
        err: null,
        fee: 5000,
        innerInstructions: [],
        logMessages: [
            'Program 11111111111111111111111111111111 invoke [1]',
            'Program log: Transfer of 1 SOL',
            'Program 11111111111111111111111111111111 success',
        ],
        postBalances: [999_990_000, 1_001_000_000, 1_000_000_000, 1],
        postTokenBalances: [
            {
                accountIndex: 2,
                mint: TOKEN_MINT.toBase58(),
                owner: RECIPIENT.toBase58(),
                tokenAmount: { amount: 1500000n, decimals: 6 },
            },
        ],
        preBalances: [1_000_000_000, 0, 1_000_000_000, 1],
        preTokenBalances: [
            {
                accountIndex: 2,
                mint: TOKEN_MINT.toBase58(),
                owner: RECIPIENT.toBase58(),
                tokenAmount: { amount: 500000n, decimals: 6 },
            },
        ],
        rewards: [],
    },
    slot: 312_456_789,
    transaction: {
        message: {
            accountKeys: [
                { pubkey: FEE_PAYER, signer: true, source: 'transaction', writable: true },
                { pubkey: RECIPIENT, signer: false, source: 'transaction', writable: true },
                { pubkey: TOKEN_ACCOUNT, signer: false, source: 'transaction', writable: true },
                {
                    pubkey: new PublicKey(SystemProgram.programId),
                    signer: false,
                    source: 'transaction',
                    writable: false,
                },
            ],
            addressTableLookups: [],
            instructions: [
                {
                    parsed: {
                        info: {
                            destination: RECIPIENT.toBase58(),
                            lamports: 1_000_000_000,
                            source: FEE_PAYER.toBase58(),
                        },
                        type: 'transfer',
                    },
                    program: 'system',
                    programId: new PublicKey(SystemProgram.programId),
                    stackHeight: null,
                },
            ],
            recentBlockhash: '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
        },
        signatures: [DEFAULT_SIGNATURE],
    },
    version: 'legacy',
} as unknown as TransactionWithMeta;

export const MOCK_PARSED_TX = mockParsedTransactionDetails({ transactionWithMeta: BASE_TX });

/** A transaction whose RPC returned no logs, like a v2 transaction. The Logs section hides for it. */
export const MOCK_NO_LOGS_TX = mockParsedTransactionDetails({
    transactionWithMeta: {
        ...BASE_TX,
        meta: { ...BASE_TX.meta, logMessages: null } as unknown as TransactionWithMeta['meta'],
    },
});

/** A transaction whose RPC returned an empty log array. The Logs section hides for it too. */
export const MOCK_EMPTY_LOGS_TX = mockParsedTransactionDetails({
    transactionWithMeta: {
        ...BASE_TX,
        meta: { ...BASE_TX.meta, logMessages: [] } as unknown as TransactionWithMeta['meta'],
    },
});

/** A transaction whose first instruction failed before it logged anything. */
export const MOCK_EMPTY_LOGS_FAILED_TX = mockParsedTransactionDetails({
    transactionWithMeta: {
        ...BASE_TX,
        meta: {
            ...BASE_TX.meta,
            err: { InstructionError: [0, 'InvalidAccountData'] },
            logMessages: [],
        } as unknown as TransactionWithMeta['meta'],
    },
});

/** The transfer with a fee above its single signer's base fee, so a priority fee derived from it is not 0. */
export const MOCK_PARSED_PRIORITY_FEE_TX = mockParsedTransactionDetails({
    transactionWithMeta: { ...BASE_TX, meta: { ...BASE_TX.meta, fee: 15_000 } } as unknown as TransactionWithMeta,
});

export const MEMO_TEXT = 'PAYOUT-EX-abac8c1d-741d-4d1c-af22-07dece7c0518';

export const MOCK_PARSED_MEMO_TX = mockParsedTransactionDetails({
    transactionWithMeta: {
        ...BASE_TX,
        transaction: {
            ...BASE_TX.transaction,
            message: {
                ...BASE_TX.transaction.message,
                instructions: [
                    ...BASE_TX.transaction.message.instructions,
                    {
                        parsed: MEMO_TEXT,
                        program: 'spl-memo',
                        programId: new PublicKey(LEGACY_MEMO_PROGRAM_ADDRESS_V1),
                    },
                ],
            },
        },
    },
});

export const MOCK_PARSED_TX_NO_BLOCK_TIME = mockParsedTransactionDetails({
    transactionWithMeta: { ...BASE_TX, blockTime: null },
});

export const MOCK_FAILED_TX = mockParsedTransactionDetails({
    transactionWithMeta: {
        ...BASE_TX,
        meta: {
            ...BASE_TX.meta,
            err: { InstructionError: [0, 'GenericError'] },
            logMessages: [
                'Program 11111111111111111111111111111111 invoke [1]',
                'Program log: insufficient funds',
                'Program 11111111111111111111111111111111 failed: custom program error: 0x1',
            ],
        } as unknown as TransactionWithMeta['meta'],
    },
});

// Built from real wire bytes rather than hand-picked numbers, so the size and the compute unit limit the
// summary renders are the ones these bytes actually carry.
function createRawTransaction(bytes: Uint8Array): RawTransaction {
    const { messageBytes, version } = decodeWireTransaction(bytes);
    const message = VersionedMessage.deserialize(version === 2 ? toV1MessageBytes(messageBytes) : messageBytes);

    return {
        message,
        messageBytes,
        parsedTransaction: fromRpcTransaction({ transaction: [toBase64(bytes), 'base64'] }),
        serializedSize: bytes.length,
        slot: 372_654_321,
        transaction: TransactionMessage.decompile(message),
    };
}

const RAW_TX = createRawTransaction(createWeb3TransactionBytes('legacy'));

export const MOCK_RAW_TX = mockRawTransactionDetails({ raw: { ...RAW_TX, blockTime: 1_716_000_000 } });

export const MOCK_RAW_TX_NO_BLOCK_TIME = mockRawTransactionDetails({ raw: RAW_TX });

/** Accurately budgeted: requests 1,000 compute units for a transfer that consumes 150 of them. */
export const MOCK_RAW_TIGHT_BUDGET_TX = mockRawTransactionDetails({
    raw: createRawTransaction(createWeb3TransactionBytes('legacy', { computeUnitLimit: 1_000 })),
});

/**
 * A wallet's default 200,000 compute unit request left in place over a transfer that uses 150. The
 * executed cost the RPC reports is unchanged — only the *requested* cost, which SIMD-0553 charges
 * on, blows up.
 */
export const MOCK_RAW_LOOSE_BUDGET_TX = mockRawTransactionDetails({
    raw: createRawTransaction(createWeb3TransactionBytes('legacy', { computeUnitLimit: 200_000 })),
});

/** A v1 transaction whose message declares no resource limits. */
export const MOCK_RAW_V1_NO_LIMIT_TX = mockRawTransactionDetails({
    raw: createRawTransaction(createV1TransactionBytes({})),
});

/**
 * The transfer as a v1 transaction that declares no compute unit limit, with 0 units consumed to match its 0 budget.
 * The fee exceeds the base fee, so a priority fee derived from it is not 0, unlike the undeclared v1 priority fee.
 */
export const MOCK_PARSED_V1_NO_LIMIT_TX = mockParsedTransactionDetails({
    transactionWithMeta: {
        ...BASE_TX,
        meta: { ...BASE_TX.meta, computeUnitsConsumed: 0, costUnits: 1331, fee: 15_000 },
        version: 1,
    } as unknown as TransactionWithMeta,
});

export const MOCK_PARSED_V1_TX = mockParsedTransactionDetails({
    transactionWithMeta: { ...BASE_TX, version: 1 } as unknown as TransactionWithMeta,
});

/** A v1 transaction declaring every resource limit with a distinct value, so a value in the wrong row shows. */
export const MOCK_RAW_V1_TX = mockRawTransactionDetails({
    raw: createRawTransaction(
        createV1TransactionBytes({
            computeUnitLimit: 8442,
            heapSize: 262_144,
            loadedAccountsDataSizeLimit: 75_013,
            priorityFeeLamports: 10_000n,
        }),
    ),
});

export const MOCK_PARSED_V2_TX = mockParsedTransactionDetails({
    transactionWithMeta: { ...BASE_TX, version: 2 } as unknown as TransactionWithMeta,
});

export const MOCK_RAW_V2_TX = mockRawTransactionDetails({
    raw: createRawTransaction(createV2TransactionBytes(SIGNATURE_SCHEME.ed25519)),
});
