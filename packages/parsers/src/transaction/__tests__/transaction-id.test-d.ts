import type { Signature } from '@solana/kit';
import { describe, expectTypeOf, it } from 'vitest';

import type {
    getTransactionIndexKey,
    toTransactionIndexKey,
    TransactionId,
    TransactionIndexKey,
} from '../transaction-id.js';

describe('TransactionIndexKey', () => {
    it('should be the base58 signature shape the RPC takes', () => {
        expectTypeOf<TransactionIndexKey>().toEqualTypeOf<Signature>();
    });

    it('should not accept a hex transaction ID', () => {
        expectTypeOf<TransactionId>().not.toExtend<TransactionIndexKey>();
    });

    it('should be what the index key helpers return', () => {
        expectTypeOf<typeof toTransactionIndexKey>().returns.toEqualTypeOf<TransactionIndexKey>();
        expectTypeOf<typeof getTransactionIndexKey>().returns.toEqualTypeOf<TransactionIndexKey | undefined>();
    });
});
