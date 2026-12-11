import { BigNumber } from 'bignumber.js';

import type { TokenAmount } from './types';

export function toUiAmount({
    amount,
    decimals,
    multiplier,
}: TokenAmount & { multiplier?: string | undefined }): BigNumber {
    return scaleRawAmount(amount, multiplier).shiftedBy(-decimals);
}

/** The change of one token account in UI units. Each side truncates on its own, as the RPC scales each balance. */
export function toUiDelta({
    preAmount,
    postAmount,
    decimals,
    multiplier,
}: {
    preAmount: bigint;
    postAmount: bigint;
    decimals: number;
    multiplier?: string | undefined;
}): BigNumber {
    return toUiAmount({ amount: postAmount, decimals, multiplier }).minus(
        toUiAmount({ amount: preAmount, decimals, multiplier }),
    );
}

function scaleRawAmount(amount: bigint, multiplier: string | undefined): BigNumber {
    if (multiplier === undefined) return new BigNumber(amount.toString());
    const product = Math.trunc(Number(amount) * Number(multiplier));
    return Number.isFinite(product) ? new BigNumber(BigInt(product).toString()) : new BigNumber(product);
}
