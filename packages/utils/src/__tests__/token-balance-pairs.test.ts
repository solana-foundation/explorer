import { describe, expect, it } from 'vitest';

import { pairTokenBalances } from '../token-balance-pairs.js';

const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const OTHER_MINT = 'So11111111111111111111111111111111111111112';

type Balance = { accountIndex: number; mint: string; owner: string; amount: number };

describe('pairTokenBalances', () => {
    it('should pair the balances of one account and sort the pairs by account index', () => {
        const pairs = pair([balance(3, 1), balance(1, 4)], [balance(3, 3), balance(1, 2)]);

        expect(pairs).toEqual([
            { accountIndex: 1, mint: MINT, owner: 'owner', post: balance(1, 2), pre: balance(1, 4) },
            { accountIndex: 3, mint: MINT, owner: 'owner', post: balance(3, 3), pre: balance(3, 1) },
        ]);
    });

    it('should zero the pre balance of an account created in the transaction', () => {
        expect(pair([], [balance(2, 5)])).toEqual([
            { accountIndex: 2, mint: MINT, owner: 'owner', post: balance(2, 5), pre: balance(2, 0) },
        ]);
    });

    it('should zero the post balance and give no owner for an account closed in the transaction', () => {
        expect(pair([balance(2, 4)], [])).toEqual([
            { accountIndex: 2, mint: MINT, owner: undefined, post: balance(2, 0), pre: balance(2, 4) },
        ]);
    });

    it('should give one pair per mint when the mint of an account changes', () => {
        expect(pair([balance(2, 4)], [balance(2, 7, OTHER_MINT)])).toEqual([
            { accountIndex: 2, mint: MINT, owner: 'owner', post: balance(2, 0), pre: balance(2, 4) },
            {
                accountIndex: 2,
                mint: OTHER_MINT,
                owner: 'owner',
                post: balance(2, 7, OTHER_MINT),
                pre: balance(2, 0, OTHER_MINT),
            },
        ]);
    });
});

function pair(pre: Balance[], post: Balance[]) {
    return pairTokenBalances(pre, post, entry => ({ ...entry, amount: 0 }));
}

function balance(accountIndex: number, amount: number, mint = MINT): Balance {
    return { accountIndex, amount, mint, owner: 'owner' };
}
