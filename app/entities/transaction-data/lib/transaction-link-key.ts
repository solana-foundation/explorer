import { getTransactionIndexKey, type ParsedTransaction } from '@explorer/parsers/transaction';

/**
 * The key Explorer shows and links a transaction by: the hex ID for v2, otherwise its first signature.
 * `undefined` for a v2 transaction without an ID, and for one without an Ed25519 first signature.
 */
export function getTransactionLinkKey(transaction: ParsedTransaction): string | undefined {
    if (transaction.version === 2 && transaction.transactionId) return transaction.transactionId;
    return getTransactionIndexKey(transaction);
}
