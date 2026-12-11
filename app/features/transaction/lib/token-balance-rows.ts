import type { TransactionTokenBalance } from '@entities/token-amount';
import { pairTokenBalances } from '@explorer/utils';
import { invariant } from '@shared/lib/invariant';
import type { ParsedMessageAccount, PublicKey } from '@solana/web3.js';

export type TokenBalanceRow = {
    account: PublicKey;
    owner?: string | undefined;
    mint: string;
    preAmount: bigint;
    postAmount: bigint;
    decimals: number;
    accountIndex: number;
};

export function generateTokenBalanceRows(
    preTokenBalances: TransactionTokenBalance[],
    postTokenBalances: TransactionTokenBalance[],
    accounts: ParsedMessageAccount[],
): TokenBalanceRow[] {
    return pairTokenBalances(preTokenBalances, postTokenBalances, withZeroAmount).map(
        ({ accountIndex, mint, owner, post, pre }) => {
            const account = accounts.at(accountIndex)?.pubkey;
            invariant(account, `account index ${accountIndex} out of range`);
            return {
                account,
                accountIndex,
                decimals: post.tokenAmount.decimals,
                mint,
                owner,
                postAmount: post.tokenAmount.amount,
                preAmount: pre.tokenAmount.amount,
            };
        },
    );
}

function withZeroAmount(balance: TransactionTokenBalance): TransactionTokenBalance {
    return { ...balance, tokenAmount: { amount: 0n, decimals: balance.tokenAmount.decimals } };
}
