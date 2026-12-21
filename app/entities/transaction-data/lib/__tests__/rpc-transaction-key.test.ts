import { DEFAULT_SIGNATURE } from '@__fixtures__/gen';

import { V2_INDEX_KEY, V2_TRANSACTION_ID } from '../../__fixtures__/wire-transactions';
import { toRpcTransactionKey } from '../rpc-transaction-key';

describe('toRpcTransactionKey', () => {
    it.each([
        ['a base58 signature unchanged', DEFAULT_SIGNATURE, DEFAULT_SIGNATURE],
        ['a hex v2 transaction ID as its base58 index key', V2_TRANSACTION_ID, V2_INDEX_KEY],
        ['an unrecognised value unchanged instead of throwing', 'not-a-key', 'not-a-key'],
    ])('should return %s', (_, value, expected) => {
        expect(toRpcTransactionKey(value)).toBe(expected);
    });
});
