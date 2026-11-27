import { BigNumber } from 'bignumber.js';

import type { TokenAmount } from './types';

// The token program scales with an f64 product that it truncates toward zero. Exact decimal
// arithmetic would differ from the amount that the RPC returns.
export function toUiAmount({ amount, decimals, multiplier }: TokenAmount & { multiplier: string }): BigNumber {
    const scaledRawAmount =
        multiplier === '1'
            ? new BigNumber(amount.toString())
            : new BigNumber(BigInt(Math.trunc(Number(amount) * Number(multiplier))).toString());
    return scaledRawAmount.shiftedBy(-decimals);
}
