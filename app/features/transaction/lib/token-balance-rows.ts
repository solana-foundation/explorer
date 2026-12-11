import type { TransactionTokenBalance } from '@entities/token-amount';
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
    const preBalanceMap = new Map<number, TransactionTokenBalance>();
    const postBalanceMap = new Map<number, TransactionTokenBalance>();

    preTokenBalances.forEach(balance => preBalanceMap.set(balance.accountIndex, balance));
    postTokenBalances.forEach(balance => postBalanceMap.set(balance.accountIndex, balance));

    // Check if any pre token balances do not have corresponding
    // post token balances. If not, insert a post balance of zero
    // so that the delta is displayed properly
    for (const [index, preBalance] of preBalanceMap) {
        if (!postBalanceMap.has(index)) {
            postBalanceMap.set(index, {
                accountIndex: index,
                mint: preBalance.mint,
                owner: undefined,
                tokenAmount: { amount: 0n, decimals: preBalance.tokenAmount.decimals },
            });
        }
    }

    const rows: TokenBalanceRow[] = [];

    for (const { tokenAmount, accountIndex, mint, owner } of postBalanceMap.values()) {
        const preBalance = preBalanceMap.get(accountIndex);
        const account = accounts.at(accountIndex)?.pubkey;
        invariant(account, `account index ${accountIndex} out of range`);

        const { amount: postAmount, decimals } = tokenAmount;

        // case where mint changes
        if (preBalance && preBalance.mint !== mint) {
            rows.push({
                account,
                accountIndex,
                decimals: preBalance.tokenAmount.decimals,
                mint: preBalance.mint,
                owner,
                postAmount: 0n,
                preAmount: preBalance.tokenAmount.amount,
            });

            rows.push({ account, accountIndex, decimals, mint, owner, postAmount, preAmount: 0n });
            continue;
        }

        rows.push({
            account,
            accountIndex,
            decimals,
            mint,
            owner,
            postAmount,
            preAmount: preBalance?.tokenAmount.amount ?? 0n,
        });
    }

    return rows.sort((a, b) => a.accountIndex - b.accountIndex);
}
