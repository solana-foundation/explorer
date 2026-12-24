import type { TransactionTokenBalance } from '@entities/token-amount';
import { PublicKey } from '@solana/web3.js';

import { generateTokenBalanceRows } from '../token-balance-rows';

const MINT = 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W';
const OTHER_MINT = 'So11111111111111111111111111111111111111112';
const ACCOUNTS = [PublicKey.default, new PublicKey(MINT)].map(pubkey => ({ pubkey, signer: false, writable: true }));

describe('generateTokenBalanceRows', () => {
    it('should give the account and the raw amounts of a changed account and of a closed one', () => {
        const rows = generateTokenBalanceRows(
            [tokenBalance(0, MINT, 100n), tokenBalance(1, MINT, 270n)],
            [tokenBalance(0, MINT, 150n)],
            ACCOUNTS,
        );

        expect(rows).toEqual([
            {
                account: ACCOUNTS[0]?.pubkey,
                accountIndex: 0,
                decimals: 2,
                mint: MINT,
                owner: 'owner',
                postAmount: 150n,
                preAmount: 100n,
                preOwner: 'owner',
            },
            {
                account: ACCOUNTS[1]?.pubkey,
                accountIndex: 1,
                decimals: 2,
                mint: MINT,
                owner: undefined,
                postAmount: 0n,
                preAmount: 270n,
                preOwner: 'owner',
            },
        ]);
    });

    it('should keep the decimals of each mint when the mint of an account changes', () => {
        const rows = generateTokenBalanceRows(
            [tokenBalance(0, MINT, 100n)],
            [tokenBalance(0, OTHER_MINT, 7n, 9)],
            ACCOUNTS,
        );

        expect(rows).toMatchObject([
            { decimals: 2, mint: MINT, postAmount: 0n, preAmount: 100n },
            { decimals: 9, mint: OTHER_MINT, postAmount: 7n, preAmount: 0n },
        ]);
    });
});

function tokenBalance(accountIndex: number, mint: string, amount: bigint, decimals = 2): TransactionTokenBalance {
    return { accountIndex, mint, owner: 'owner', tokenAmount: { amount, decimals } };
}
