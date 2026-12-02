import { BigNumber } from 'bignumber.js';

import type { TokenAmount } from './types';

export function toUiAmount({ amount, decimals, multiplier }: TokenAmount & { multiplier?: string }): BigNumber {
    const scaledRawAmount =
        multiplier === undefined
            ? new BigNumber(amount.toString())
            : new BigNumber(BigInt(Math.trunc(Number(amount) * Number(multiplier))).toString());
    return scaledRawAmount.shiftedBy(-decimals);
}
