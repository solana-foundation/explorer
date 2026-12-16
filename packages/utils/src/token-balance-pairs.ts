type TokenBalanceEntry = {
    accountIndex: number;
    mint: string;
    owner?: string | undefined;
};

export type TokenBalancePair<T> = {
    accountIndex: number;
    mint: string;
    owner: string | undefined;
    pre: T;
    post: T;
};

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
