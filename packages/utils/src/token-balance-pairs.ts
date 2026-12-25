type TokenBalanceEntry = {
    accountIndex: number;
    mint: string;
    owner?: string | undefined;
};

export type TokenBalancePair<T> = {
    accountIndex: number;
    mint: string;
    preOwner: string | undefined;
    postOwner: string | undefined;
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
        const { accountIndex, mint, owner: postOwner } = post;
        const pre = preBalances.get(accountIndex);
        const preOwner = pre?.owner;
        if (pre === undefined) {
            pairs.push({ accountIndex, mint, post, postOwner, pre: withZeroAmount(post), preOwner });
        } else if (pre.mint !== mint) {
            pairs.push({ accountIndex, mint: pre.mint, post: withZeroAmount(pre), postOwner, pre, preOwner });
            pairs.push({ accountIndex, mint, post, postOwner, pre: withZeroAmount(post), preOwner });
        } else {
            pairs.push({ accountIndex, mint, post, postOwner, pre, preOwner });
        }
    }
    for (const pre of preBalances.values()) {
        if (postBalances.has(pre.accountIndex)) continue;
        const { accountIndex, mint, owner: preOwner } = pre;
        pairs.push({ accountIndex, mint, post: withZeroAmount(pre), postOwner: undefined, pre, preOwner });
    }

    return pairs.sort((a, b) => a.accountIndex - b.accountIndex);
}

type OwnedAmounts = { owner: string | undefined; preAmount: bigint; postAmount: bigint };

/** When the owner changes, the old owner loses the whole pre amount and the new owner gains the whole post amount. */
export function splitAmountsByOwner({
    preOwner,
    postOwner,
    preAmount,
    postAmount,
}: {
    preOwner: string | undefined;
    postOwner: string | undefined;
    preAmount: bigint;
    postAmount: bigint;
}): OwnedAmounts[] {
    if (!preOwner || !postOwner || preOwner === postOwner) {
        return [{ owner: postOwner ?? preOwner, postAmount, preAmount }];
    }
    return [
        { owner: preOwner, postAmount: 0n, preAmount },
        { owner: postOwner, postAmount, preAmount: 0n },
    ];
}
