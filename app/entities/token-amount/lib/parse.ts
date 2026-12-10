import { BigIntFromUnsignedInteger } from '@validators/number';
import { create, integer, min, object } from 'superstruct';

import type { TokenAmount, TransactionTokenBalance } from './types';

export const TokenDecimals = min(integer(), 0);

export const TokenAmountStruct = object({
    amount: BigIntFromUnsignedInteger,
    decimals: TokenDecimals,
});

export function parseTokenAmount(amount: string | number, decimals: number): TokenAmount {
    return create({ amount, decimals }, TokenAmountStruct);
}

export function parseTokenBalance({
    accountIndex,
    mint,
    owner,
    uiTokenAmount,
}: RawTokenBalance): TransactionTokenBalance {
    return { accountIndex, mint, owner, tokenAmount: parseTokenAmount(uiTokenAmount.amount, uiTokenAmount.decimals) };
}

type RawTokenBalance = {
    accountIndex: number;
    mint: string;
    owner?: string;
    uiTokenAmount: { amount: string; decimals: number };
};
