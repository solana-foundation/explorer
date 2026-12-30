import { describe, expect, it } from 'vitest';

import { gen } from '../../__tests__/gen.js';
import { getBalanceChanges } from '../balance-changes.js';

const KEYS = ['payer', 'receiver', 'tokenAccount', 'program'];
const MINT = gen.mint(1);

// Some providers scale `uiAmountString`, so every balance holds one that disagrees with its raw amount
function tokenBalance(accountIndex: number, amount: string | undefined, decimals = 6) {
    return { accountIndex, mint: MINT, owner: 'payer', uiTokenAmount: { amount, decimals, uiAmountString: '999' } };
}

describe('getBalanceChanges', () => {
    it('should give the SOL and token changes as unscaled decimals, without the fee, and omit an account whose balance stays the same', () => {
        const changes = getBalanceChanges(
            {
                err: null,
                fee: 5000,
                postBalances: [999_952_335n, 42_665, 2_039_280, 1],
                postTokenBalances: [tokenBalance(2, '270363287'), tokenBalance(3, '8')],
                preBalances: [1_000_000_000n, 0, 2_039_280, 1],
                preTokenBalances: [tokenBalance(3, '8')],
            },
            KEYS,
        );

        expect(changes).toEqual([
            { account: 'payer', asset: 'sol', delta: '-0.000042665' },
            { account: 'receiver', asset: 'sol', delta: '0.000042665' },
            { account: 'tokenAccount', asset: 'token', delta: '270.363287', mint: MINT, owner: 'payer' },
        ]);
    });

    it('should keep every digit of a SOL change above Number.MAX_SAFE_INTEGER lamports and drop the trailing zero', () => {
        const changes = getBalanceChanges(
            { err: null, fee: 5000, postBalances: [0, 90_071_992_547_409_930n], preBalances: [5000, 0] },
            KEYS,
        );

        expect(changes).toEqual([{ account: 'receiver', asset: 'sol', delta: '90071992.54740993' }]);
    });

    it('should keep every digit of a token change above Number.MAX_SAFE_INTEGER and drop the trailing zero', () => {
        const changes = getBalanceChanges(
            {
                err: null,
                fee: 5000,
                postTokenBalances: [tokenBalance(2, '1')],
                preTokenBalances: [tokenBalance(2, '18446744073709551611')],
            },
            KEYS,
        );

        expect(changes).toMatchObject([{ delta: '-18446744073709.55161' }]);
    });

    it.each([
        ['has no amount', tokenBalance(2, undefined)],
        ['has an amount that is not a string of digits', tokenBalance(2, '-1.5')],
        ['has decimals that differ from the other balance', tokenBalance(2, '1', 9)],
    ])('should give no token change when a balance %s', (_case, malformed) => {
        const meta = { err: null, fee: 5000 };
        const valid = tokenBalance(2, '7');

        expect(getBalanceChanges({ ...meta, postTokenBalances: [malformed], preTokenBalances: [valid] }, KEYS)).toEqual(
            [],
        );
        expect(getBalanceChanges({ ...meta, postTokenBalances: [valid], preTokenBalances: [malformed] }, KEYS)).toEqual(
            [],
        );
    });

    it.each([undefined, -1, 1.5, 256])('should give no token change for decimals of %s', decimals => {
        const balance = { ...tokenBalance(2, '7'), uiTokenAmount: { amount: '7', decimals } };

        expect(
            getBalanceChanges({ err: null, fee: 5000, postTokenBalances: [balance], preTokenBalances: [] }, KEYS),
        ).toEqual([]);
    });

    it.each([
        ['pre', { postTokenBalances: [tokenBalance(2, '7')], preTokenBalances: null }],
        ['post', { preTokenBalances: [tokenBalance(2, '7')] }],
    ])('should give no token change when the RPC reports no %s token balance list', (_list, balances) => {
        expect(getBalanceChanges({ err: null, fee: 5000, ...balances }, KEYS)).toEqual([]);
    });

    it('should take the whole pre balance from the old owner and give the whole post balance to the new owner', () => {
        const changes = getBalanceChanges(
            {
                err: null,
                fee: 5000,
                postTokenBalances: [{ ...tokenBalance(2, '6000000'), owner: 'receiver' }],
                preTokenBalances: [tokenBalance(2, '10000000')],
            },
            KEYS,
        );

        expect(changes).toEqual([
            { account: 'tokenAccount', asset: 'token', delta: '-10', mint: MINT, owner: 'payer' },
            { account: 'tokenAccount', asset: 'token', delta: '6', mint: MINT, owner: 'receiver' },
        ]);
    });

    it('should keep the owner of a token account that the transaction closes', () => {
        const changes = getBalanceChanges(
            { err: null, fee: 5000, postTokenBalances: [], preTokenBalances: [tokenBalance(2, '8000000')] },
            KEYS,
        );

        expect(changes).toEqual([{ account: 'tokenAccount', asset: 'token', delta: '-8', mint: MINT, owner: 'payer' }]);
    });

    it('should give no change when the meta is absent or holds no balances', () => {
        expect(getBalanceChanges(null, KEYS)).toEqual([]);
        expect(getBalanceChanges({ err: null, fee: 5000 }, KEYS)).toEqual([]);
    });
});
