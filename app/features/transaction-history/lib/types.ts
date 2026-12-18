import type { TransactionTokenBalance } from '@entities/token-amount';
import type { TransactionInstructionSource } from '@entities/transfer-instruction';
import type { Address, Commitment } from '@solana/kit';

export type TokenTransfersMap = Map<string, TokenTransferSourceData>;
export type FailedTransactionSignatures = Set<string>;

/** The parts of a listed transaction that the token transfers card reads. */
export type TokenTransferSourceData = TransactionInstructionSource & {
    /** Indexed by `TransactionTokenBalance.accountIndex`. */
    accountAddresses: readonly Address[];
    preTokenBalances: readonly TransactionTokenBalance[];
    postTokenBalances: readonly TransactionTokenBalance[];
};

export type TokenTransferSourceResult =
    { status: 'loaded'; source: TokenTransferSourceData } | { status: 'failed' } | { status: 'skipped' };

export type HistoryRow = {
    signature: string;
    slot: number;
    /** A string or an object, e.g. "InvalidProgramForExecution" or `{ InstructionError: [0, { Custom: 1 }] }`. */
    err: string | object | null;
    memo?: string | null | undefined;
    blockTime?: number | null | undefined;
    confirmationStatus?: Commitment | undefined;
    // `getTransactionsForAddress` returns a transaction's position within its slot; the standard
    // `getSignaturesForAddress` does not. Optional so both sources share one row type.
    transactionIndex?: number | undefined;
};

export type AccountHistory = {
    fetched: HistoryRow[];
    tokenTransfersMap?: TokenTransfersMap | undefined;
    failedTransactionSignatures?: FailedTransactionSignatures | undefined;
    filtered?: boolean | undefined;
    foundOldest: boolean;
    // Opaque cursor returned by the RPC; threaded back to load the next page. Absent once
    // the stream ends — the wire's `null` is normalised away at the api boundary.
    paginationToken?: string | undefined;
};

export type HistoryUpdate =
    { history: AccountHistory | undefined; append: boolean } | { signature: string; result: TokenTransferSourceResult };
