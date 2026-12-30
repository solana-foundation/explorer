const FEE_PAYER_INDEX = 0;

type LamportBalances = {
    fee: number | bigint;
    preBalances?: readonly (number | bigint)[] | null;
    postBalances?: readonly (number | bigint)[] | null;
};

export function getLamportChangeExcludingFee(
    { fee, postBalances, preBalances }: LamportBalances,
    accountIndex: number,
): bigint | undefined {
    const pre = preBalances?.[accountIndex];
    const post = postBalances?.[accountIndex];
    if (pre === undefined || post === undefined) return undefined;
    return BigInt(post) - BigInt(pre) + (accountIndex === FEE_PAYER_INDEX ? BigInt(fee) : 0n);
}
