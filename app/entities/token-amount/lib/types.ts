export type TokenAmount = {
    amount: bigint;
    decimals: number;
};

export type TransactionTokenBalance = {
    accountIndex: number;
    mint: string;
    owner: string | undefined;
    tokenAmount: TokenAmount;
};
