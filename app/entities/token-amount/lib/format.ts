import { BigNumber } from 'bignumber.js';

import { toUiAmount } from './to-ui-amount';
import type { TokenAmount } from './types';

export function formatTokenAmount(tokenAmount: TokenAmount & { multiplier?: string | undefined }): string {
    return formatUiAmount(toUiAmount(tokenAmount));
}

export function formatUiAmount(uiAmount: BigNumber.Value): string {
    return new BigNumber(uiAmount).toFormat();
}
