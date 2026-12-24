import { InlineAddress } from '@components/common/InlineAddress';
import { formatUiAmount, toUiAmount } from '@entities/token-amount';
import { useMintAccountInfo } from '@providers/accounts';
import { getAmountMultiplier, useScaledUiAmountMultiplier } from '@providers/accounts/tokens';
import { PublicKey } from '@solana/web3.js';
import { BigNumber } from 'bignumber.js';

export function ExplanationTokenAmount({ amount, mint }: { amount: string; mint: string }) {
    const multiplier = getAmountMultiplier(useScaledUiAmountMultiplier(mint));
    const decimals = useMintAccountInfo(mint)?.decimals;

    return (
        <>
            <strong className="font-semibold text-white">
                {formatUiAmount(scale({ amount, decimals, multiplier }))}
            </strong>{' '}
            <InlineAddress pubkey={new PublicKey(mint)} link fetchTokenLabelInfo />
        </>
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
