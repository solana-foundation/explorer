import type { TransactionWithMeta } from '@entities/transaction-data';
import type { ConfirmedSignatureInfo } from '@solana/web3.js';

export type TransactionMap = Map<string, TransactionWithMeta>;
export type FailedTransactionSignatures = Set<string>;

export type ParsedTransactionResult =
    { status: 'loaded'; transaction: TransactionWithMeta } | { status: 'failed' } | { status: 'skipped' };

export type HistoryRow = Omit<ConfirmedSignatureInfo, 'memo'> & {
    memo?: string | null | undefined;
    // `getTransactionsForAddress` returns a transaction's position within its slot; the standard
    // `getSignaturesForAddress` does not. Optional so both sources share one row type.
    transactionIndex?: number | undefined;
};

export type AccountHistory = {
    fetched: HistoryRow[];
    transactionMap?: TransactionMap | undefined;
    failedTransactionSignatures?: FailedTransactionSignatures | undefined;
    filtered?: boolean | undefined;
    foundOldest: boolean;
    // Opaque cursor returned by the RPC; threaded back to load the next page. Absent once
    // the stream ends — the wire's `null` is normalised away at the api boundary.
    paginationToken?: string | undefined;
};

export type HistoryUpdate =
    { history: AccountHistory | undefined; append: boolean } | { signature: string; result: ParsedTransactionResult };
