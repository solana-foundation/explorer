import { isTransactionIndexKey, toTransactionIndexKey } from '@explorer/parsers/transaction';
import type { Signature } from '@solana/kit';

/**
 * Turns a transaction key an RPC returned into one every RPC build accepts: a v2 hex ID becomes its base58 index key.
 * Any other value passes through unchecked, since it came from the RPC.
 */
export function toRpcTransactionKey(value: string): Signature {
    return isTransactionIndexKey(value) ? toTransactionIndexKey(value) : (value as Signature);
}
