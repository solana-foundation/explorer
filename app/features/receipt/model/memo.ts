import { getTransactionMemos, type TransactionWithMeta } from '@entities/transaction-data';

export function extractMemoFromTransaction(transaction: TransactionWithMeta): string | undefined {
    return getTransactionMemos(transaction.transaction).at(0);
}
