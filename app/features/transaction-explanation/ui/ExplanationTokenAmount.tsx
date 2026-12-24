import { InlineAddress } from '@components/common/InlineAddress';
import { formatUiAmount, toUiAmount } from '@entities/token-amount';
import { useMintAccountInfo } from '@providers/accounts';
import { getAmountMultiplier, useScaledUiAmountMultiplier } from '@providers/accounts/tokens';
import { PublicKey } from '@solana/web3.js';
import { BigNumber } from 'bignumber.js';
import type { ComponentProps } from 'react';

export type SentenceAddressProps = Pick<ComponentProps<typeof InlineAddress>, 'noNicknameEditing' | 'tone'>;

type Props = { amount: string; mint: string; addressProps: SentenceAddressProps };

export function ExplanationTokenAmount({ amount, mint, addressProps }: Props) {
    const multiplier = getAmountMultiplier(useScaledUiAmountMultiplier(mint));
    const decimals = useMintAccountInfo(mint)?.decimals;

    return (
        <>
            <strong className="font-semibold text-white">
                {formatUiAmount(scale({ amount, decimals, multiplier }))}
            </strong>{' '}
            <InlineAddress pubkey={new PublicKey(mint)} link fetchTokenLabelInfo {...addressProps} />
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
