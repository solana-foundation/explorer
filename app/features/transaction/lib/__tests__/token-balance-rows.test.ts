import type { TransactionTokenBalance } from '@entities/token-amount';
import { type ParsedMessageAccount, PublicKey } from '@solana/web3.js';

import { generateTokenBalanceRows } from '../token-balance-rows';

const MINT = 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W';
const OTHER_MINT = 'So11111111111111111111111111111111111111112';
const ACCOUNTS: ParsedMessageAccount[] = [{ pubkey: new PublicKey(OTHER_MINT), signer: false, writable: true }];

describe('generateTokenBalanceRows', () => {
    it('should pair the pre and post raw amounts of one account', () => {
        const rows = generateTokenBalanceRows([tokenBalance(MINT, 100n)], [tokenBalance(MINT, 150n)], ACCOUNTS);

        expect(rows).toMatchObject([{ decimals: 2, mint: MINT, postAmount: 150n, preAmount: 100n }]);
    });

    it('should zero the post amount of an account that has no post balance', () => {
        const rows = generateTokenBalanceRows([tokenBalance(MINT, 100n)], [], ACCOUNTS);

        expect(rows).toMatchObject([{ decimals: 2, mint: MINT, postAmount: 0n, preAmount: 100n }]);
    });

    it('should zero the pre amount of an account that has no pre balance', () => {
        const rows = generateTokenBalanceRows([], [tokenBalance(MINT, 150n)], ACCOUNTS);

        expect(rows).toMatchObject([{ decimals: 2, mint: MINT, postAmount: 150n, preAmount: 0n }]);
    });

    it('should return one row for each mint when the mint of an account changes', () => {
        const rows = generateTokenBalanceRows([tokenBalance(MINT, 100n)], [tokenBalance(OTHER_MINT, 7n, 9)], ACCOUNTS);

        expect(rows).toMatchObject([
            { decimals: 2, mint: MINT, postAmount: 0n, preAmount: 100n },
            { decimals: 9, mint: OTHER_MINT, postAmount: 7n, preAmount: 0n },
        ]);
    });
});

function tokenBalance(mint: string, amount: bigint, decimals = 2): TransactionTokenBalance {
    return { accountIndex: 0, mint, owner: undefined, tokenAmount: { amount, decimals } };
}
