import { gen } from '@__fixtures__/gen';
import type { ParsedMessageAccount } from '@solana/web3.js';
import { describe, expect, it } from 'vitest';

import { toTransactionAccount } from '../transaction-account';

const PUBKEY = gen.publicKey(1);

const staticAccount: ParsedMessageAccount = { pubkey: PUBKEY, signer: true, source: 'transaction', writable: false };

describe('toTransactionAccount', () => {
    it('should map the account key to a kit account', () => {
        expect(toTransactionAccount(staticAccount)).toEqual({
            address: PUBKEY.toBase58(),
            signer: true,
            source: 'static',
            writable: false,
        });
    });

    it('should keep the lookup table source', () => {
        expect(toTransactionAccount({ ...staticAccount, source: 'lookupTable' }).source).toBe('lookupTable');
    });

    it('should map an absent source to static', () => {
        const accountWithoutSource: ParsedMessageAccount = { pubkey: PUBKEY, signer: true, writable: false };

        expect(toTransactionAccount(accountWithoutSource).source).toBe('static');
    });
});
