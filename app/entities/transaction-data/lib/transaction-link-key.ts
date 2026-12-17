// TODO(HOO-3218): move to @explorer/parsers/transaction once SIMD-0759 stabilises.
import {
    getTransactionIndexKey,
    type ParsedTransaction,
    type TransactionId,
    type TransactionIndexKey,
} from '@explorer/parsers/transaction';

/** The key Explorer shows and links a transaction by: a v2 hex ID or, for older versions, the first signature. */
export type TransactionLinkKey = TransactionId | TransactionIndexKey;

/**
 * The key Explorer shows and links a transaction by: the hex ID for v2, otherwise its first signature.
 * `undefined` for a v2 transaction without an ID, and for one without an Ed25519 first signature.
 */
export function getTransactionLinkKey(transaction: ParsedTransaction): TransactionLinkKey | undefined {
    if (transaction.version === 2 && transaction.transactionId) return transaction.transactionId;
    return getTransactionIndexKey(transaction);
}
