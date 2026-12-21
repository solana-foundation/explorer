import {
    getTransactionMemos,
    type MemoDisplayText,
    toMemoDisplayText,
    type TransactionWithMeta,
} from '@entities/transaction-data';

export function extractMemoFromTransaction(transaction: TransactionWithMeta): MemoDisplayText | undefined {
    return getTransactionMemos(transaction.transaction).map(toMemoDisplayText).at(0);
}
