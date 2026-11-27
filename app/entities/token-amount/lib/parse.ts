import type { TokenBalance } from '@solana/web3.js';
import { DigitString } from '@validators/number';
import { bigint, coerce, create, integer, min, object, union } from 'superstruct';

import type { TokenAmount, TransactionTokenBalance } from './types';

const TokenAmountStruct = object({
    amount: coerce(bigint(), union([DigitString, min(integer(), 0)]), value => BigInt(value)),
    decimals: min(integer(), 0),
});

export function parseTokenAmount(amount: string | number, decimals: number): TokenAmount {
    return create({ amount, decimals }, TokenAmountStruct);
}

export function parseTokenBalance({ accountIndex, mint, owner, uiTokenAmount }: TokenBalance): TransactionTokenBalance {
    return { accountIndex, mint, owner, tokenAmount: parseTokenAmount(uiTokenAmount.amount, uiTokenAmount.decimals) };
}
