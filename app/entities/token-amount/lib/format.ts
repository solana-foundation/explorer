import { toUiAmount } from './to-ui-amount';
import type { TokenAmount } from './types';

export type FormatOptions = {
    locale?: string;
    intl?: Intl.NumberFormatOptions;
};

export function formatTokenAmount({ amount, decimals }: TokenAmount, options: FormatOptions = {}): string {
    if (!options.locale && !options.intl) {
        return toUiAmount({ amount, decimals, multiplier: '1' }).toFixed();
    }
    return formatWithIntl({ amount, decimals }, options);
}

// Note: precision loss is possible for bigint amounts exceeding Number.MAX_SAFE_INTEGER.
export function tokenAmountToNumber({ amount, decimals }: TokenAmount): number {
    const num = Number(amount);
    if (decimals === 0) return num;
    return num / 10 ** decimals;
}

export function tokenAmountToFiat(tokenAmount: TokenAmount, pricePerToken: number): number {
    return tokenAmountToNumber(tokenAmount) * pricePerToken;
}

function formatWithIntl({ amount, decimals }: TokenAmount, options: FormatOptions = {}): string {
    const { locale = 'en-US', intl } = options;
    const value = tokenAmountToNumber({ amount, decimals });
    return new Intl.NumberFormat(locale, {
        maximumFractionDigits: decimals,
        useGrouping: false,
        ...intl,
    }).format(value);
}
