import { describe, expect, it } from 'vitest';

import { getBalanceChanges } from '../balance-changes.js';

const KEYS = ['payer', 'receiver', 'tokenAccount', 'program'];
const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

function tokenBalance(accountIndex: number, uiAmountString: string | undefined) {
    return { accountIndex, mint: MINT, owner: 'payer', uiTokenAmount: { uiAmountString } };
}

describe('getBalanceChanges', () => {
    it('should give the SOL and token changes in UI amounts, without the fee, and omit an account whose balance stays the same', () => {
        const changes = getBalanceChanges(
            {
                err: null,
                fee: 5000,
                postBalances: [999_952_335n, 42_665, 2_039_280, 1],
                postTokenBalances: [tokenBalance(2, '270.363287'), tokenBalance(3, '8')],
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

    it('should give no token change when a balance has no UI amount string', () => {
        const changes = getBalanceChanges(
            {
                err: null,
                fee: 5000,
                postTokenBalances: [tokenBalance(2, '7'), tokenBalance(3, undefined)],
                preTokenBalances: [tokenBalance(2, undefined)],
            },
            KEYS,
        );

        expect(changes).toEqual([]);
    });

    it('should give no token change when a UI amount string is not a plain decimal', () => {
        const changes = getBalanceChanges(
            {
                err: null,
                fee: 5000,
                postTokenBalances: [tokenBalance(2, 'inf'), tokenBalance(3, '7')],
                preTokenBalances: [tokenBalance(2, '1'), tokenBalance(3, '-1e3')],
            },
            KEYS,
        );

        expect(changes).toEqual([]);
    });

    it('should give no token change when equal amounts differ only in trailing zeros', () => {
        const changes = getBalanceChanges(
            {
                err: null,
                fee: 5000,
                postTokenBalances: [tokenBalance(2, '1.5'), tokenBalance(3, '0.000')],
                preTokenBalances: [tokenBalance(2, '1.50'), tokenBalance(3, '0')],
            },
            KEYS,
        );

        expect(changes).toEqual([]);
    });

    it('should keep the owner of a token account that the transaction closes', () => {
        const changes = getBalanceChanges(
            { err: null, fee: 5000, postTokenBalances: [], preTokenBalances: [tokenBalance(2, '8')] },
            KEYS,
        );

        expect(changes).toEqual([{ account: 'tokenAccount', asset: 'token', delta: '-8', mint: MINT, owner: 'payer' }]);
    });

    it('should give no change when the meta is absent or holds no balances', () => {
        expect(getBalanceChanges(null, KEYS)).toEqual([]);
        expect(getBalanceChanges({ err: null, fee: 5000 }, KEYS)).toEqual([]);
    });
});
