import { fromRpcTransaction, SIGNATURE_SCHEME } from '@explorer/parsers/transaction';

import { toBase64 } from '@/app/shared/lib/bytes';

import { createV2TransactionBytes, V2_TRANSACTION_ID } from '../../__fixtures__/wire-transactions';
import { getTransactionLinkKey } from '../transaction-link-key';

describe('getTransactionLinkKey', () => {
    it('should return the hex transaction ID of a v2 transaction instead of its base58 index key', () => {
        const transaction = fromRpcTransaction({
            transaction: [toBase64(createV2TransactionBytes(SIGNATURE_SCHEME.ed25519)), 'base64'],
            version: 2,
        });

        expect(getTransactionLinkKey(transaction)).toBe(V2_TRANSACTION_ID);
    });
});
