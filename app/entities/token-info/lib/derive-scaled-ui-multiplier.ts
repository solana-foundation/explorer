import { BigNumber } from 'bignumber.js';

/**
 * Derive the scaled UI amount multiplier straight from an RPC token balance. jsonParsed already applies
 * the multiplier to uiAmount, so multiplier = uiAmount / (rawAmount / 10^decimals). This lets holdings
 * lists show the multiplier without a per-mint account fetch. Returns `undefined` when unscaled or rawAmount is 0.
 */
export function deriveScaledUiAmountMultiplier(
    rawAmount: bigint,
    decimals: number,
    uiAmountString: string,
): string | undefined {
    if (rawAmount === 0n) return undefined;

    const baseUiAmount = new BigNumber(rawAmount.toString()).shiftedBy(-decimals);
    const multiplier = new BigNumber(uiAmountString).dividedBy(baseUiAmount);
    if (!multiplier.isFinite()) return undefined;

    // Round to shed float noise so an unscaled balance yields no multiplier and hides the tooltip.
    const rounded = multiplier.decimalPlaces(6);
    return rounded.eq(1) ? undefined : rounded.toString();
}
