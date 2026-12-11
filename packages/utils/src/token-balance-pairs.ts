/** The fields of a token balance that pairing reads. */
type TokenBalanceEntry = {
    accountIndex: number;
    mint: string;
    owner?: string | undefined;
};

/** One token account and mint, with its balance before and after a transaction. */
export type TokenBalancePair<T> = {
    accountIndex: number;
    mint: string;
    /** The owner after the transaction. An account closed in the transaction has none. */
    owner: string | undefined;
    pre: T;
    post: T;
};

/**
 * Pairs the balances of each token account by account index. A side with no balance gets
 * `withZeroAmount` of the other side, and an account whose mint changed gives one pair per mint.
 */
export function pairTokenBalances<T extends TokenBalanceEntry>(
    preTokenBalances: readonly T[],
    postTokenBalances: readonly T[],
    withZeroAmount: (balance: T) => T,
): TokenBalancePair<T>[] {
    const preBalances = new Map(preTokenBalances.map(balance => [balance.accountIndex, balance]));
    const postBalances = new Map(postTokenBalances.map(balance => [balance.accountIndex, balance]));

    const pairs: TokenBalancePair<T>[] = [];
    for (const post of postBalances.values()) {
        const { accountIndex, mint, owner } = post;
        const pre = preBalances.get(accountIndex);
        if (pre === undefined) {
            pairs.push({ accountIndex, mint, owner, post, pre: withZeroAmount(post) });
        } else if (pre.mint !== mint) {
            pairs.push({ accountIndex, mint: pre.mint, owner, post: withZeroAmount(pre), pre });
            pairs.push({ accountIndex, mint, owner, post, pre: withZeroAmount(post) });
        } else {
            pairs.push({ accountIndex, mint, owner, post, pre });
        }
    }
    for (const pre of preBalances.values()) {
        if (postBalances.has(pre.accountIndex)) continue;
        const { accountIndex, mint } = pre;
        pairs.push({ accountIndex, mint, owner: undefined, post: withZeroAmount(pre), pre });
    }

    return pairs.sort((a, b) => a.accountIndex - b.accountIndex);
}
