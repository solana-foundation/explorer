import { decimalFixedPointToString, rawDecimalFixedPoint } from '@solana/kit';

/** Exact at every size, unlike a division as `number`. */
export function formatDecimal(value: bigint, scale: number): string {
    return decimalFixedPointToString(rawDecimalFixedPoint('signed', 128, scale)(value));
}
