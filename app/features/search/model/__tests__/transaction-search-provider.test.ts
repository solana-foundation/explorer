import { V2_INDEX_KEY, V2_TRANSACTION_ID } from '@entities/transaction-data/__fixtures__/wire-transactions';
import { getBase58Decoder } from '@solana/kit';
import { PUBLIC_KEY_LENGTH, SIGNATURE_LENGTH_IN_BYTES } from '@solana/web3.js';
import { describe, expect, it } from 'vitest';

import { transactionSearchProvider } from '../transaction-search-provider';
import { createSearchContext } from './provider-test-utils';

const BASE58_DECODER = getBase58Decoder();

const ctx = createSearchContext();

describe('transactionSearchProvider', () => {
    it('should have kind "fallback"', () => {
        expect(transactionSearchProvider.kind).toBe('fallback');
    });

    it('should return a transaction option for a valid 64-byte bs58 string', () => {
        const sig = BASE58_DECODER.decode(new Uint8Array(SIGNATURE_LENGTH_IN_BYTES).fill(1));
        const results = transactionSearchProvider.search(sig, ctx);
        expect(results).toEqual([
            {
                label: 'Transactions',
                options: [{ label: sig, pathname: `/tx/${sig}`, type: 'tx', value: [sig] }],
            },
        ]);
    });

    it('should link a hex transaction ID to its index key', () => {
        expect(transactionSearchProvider.search(V2_TRANSACTION_ID, ctx)).toEqual([
            {
                label: 'Transactions',
                options: [
                    {
                        label: V2_TRANSACTION_ID,
                        pathname: `/tx/${V2_INDEX_KEY}`,
                        type: 'tx',
                        value: [V2_TRANSACTION_ID],
                    },
                ],
            },
        ]);
    });

    it('should link an uppercase hex transaction ID to the same index key', () => {
        const query = V2_TRANSACTION_ID.toUpperCase();

        expect(transactionSearchProvider.search(query, ctx)).toEqual([
            {
                label: 'Transactions',
                options: [{ label: query, pathname: `/tx/${V2_INDEX_KEY}`, type: 'tx', value: [query] }],
            },
        ]);
    });

    it('should return empty for 63 hex chars', () => {
        expect(transactionSearchProvider.search(V2_TRANSACTION_ID.slice(1), ctx)).toEqual([]);
    });

    it('should return empty for a 32-byte bs58 string', () => {
        const address = BASE58_DECODER.decode(new Uint8Array(PUBLIC_KEY_LENGTH));
        expect(transactionSearchProvider.search(address, ctx)).toEqual([]);
    });

    it('should return empty for invalid bs58', () => {
        expect(transactionSearchProvider.search('not-valid!!!', ctx)).toEqual([]);
    });
});
