import { InlineTokenAmount } from '@components/common/InlineTokenAmount';
import { toUiAmount } from '@entities/token-amount';
import { useMintAccountInfo } from '@providers/accounts';
import { BigNumber } from 'bignumber.js';

type Props = { amount: string; mint: string; isInFailure: boolean };

export function ExplanationTokenAmount({ amount, mint, isInFailure }: Props) {
    const decimals = useMintAccountInfo(mint)?.decimals;

    return (
        <InlineTokenAmount
            mint={mint}
            emphasis="strong"
            isInFailure={isInFailure}
            toAmount={multiplier => scale({ amount, decimals, multiplier })}
        />
    );
}

// Scales here and not on the server, because an answer is cached for longer than a multiplier is in effect.
function scale({
    amount,
    decimals,
    multiplier,
}: {
    amount: string;
    decimals: number | undefined;
    multiplier: string | undefined;
}): BigNumber.Value {
    if (multiplier === undefined || decimals === undefined) return amount;
    return toUiAmount({ amount: BigInt(new BigNumber(amount).shiftedBy(decimals).toFixed(0)), decimals, multiplier });
}
