import { describe, expect, it } from 'vitest';

import { pairTokenBalances } from '../token-balance-pairs.js';

const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const OTHER_MINT = 'So11111111111111111111111111111111111111112';

const SAME_OWNER = { postOwner: 'owner', preOwner: 'owner' };

type Balance = { accountIndex: number; mint: string; owner: string; amount: number };

describe('pairTokenBalances', () => {
    it('should pair the balances of one account and sort the pairs by account index', () => {
        const pairs = pair([balance(3, 1), balance(1, 4)], [balance(3, 3), balance(1, 2)]);

        expect(pairs).toEqual([
            { accountIndex: 1, mint: MINT, ...SAME_OWNER, post: balance(1, 2), pre: balance(1, 4) },
            { accountIndex: 3, mint: MINT, ...SAME_OWNER, post: balance(3, 3), pre: balance(3, 1) },
        ]);
    });

    it('should zero the pre balance of an account created in the transaction', () => {
        expect(pair([], [balance(2, 5)])).toEqual([
            {
                accountIndex: 2,
                mint: MINT,
                post: balance(2, 5),
                postOwner: 'owner',
                pre: balance(2, 0),
                preOwner: undefined,
            },
        ]);
    });

    it('should zero the post balance and give no post owner for an account closed in the transaction', () => {
        expect(pair([balance(2, 4)], [])).toEqual([
            {
                accountIndex: 2,
                mint: MINT,
                post: balance(2, 0),
                postOwner: undefined,
                pre: balance(2, 4),
                preOwner: 'owner',
            },
        ]);
    });

    it('should give one pair per mint, each with both owners, when the mint and the owner of an account change', () => {
        const pre = balance(2, 4);
        const post = { ...balance(2, 7), mint: OTHER_MINT, owner: 'newOwner' };
        const owners = { postOwner: 'newOwner', preOwner: 'owner' };

        expect(pair([pre], [post])).toEqual([
            { ...owners, accountIndex: 2, mint: MINT, post: { ...pre, amount: 0 }, pre },
            { ...owners, accountIndex: 2, mint: OTHER_MINT, post, pre: { ...post, amount: 0 } },
        ]);
    });
});

function pair(pre: Balance[], post: Balance[]) {
    return pairTokenBalances(pre, post, entry => ({ ...entry, amount: 0 }));
}

function balance(accountIndex: number, amount: number): Balance {
    return { accountIndex, amount, mint: MINT, owner: 'owner' };
}
