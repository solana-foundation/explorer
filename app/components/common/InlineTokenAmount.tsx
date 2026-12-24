import { formatUiAmount } from '@entities/token-amount';
import { getAmountMultiplier, useScaledUiAmountMultiplier } from '@providers/accounts/tokens';
import { PublicKey } from '@solana/web3.js';
import type { BigNumber } from 'bignumber.js';
import { cva, type VariantProps } from 'class-variance-authority';

import { FailedSentenceAddress } from './FailedSentenceAddress';
import { InlineAddress } from './InlineAddress';

const amountVariants = cva('', {
    defaultVariants: { emphasis: 'none' },
    variants: {
        emphasis: { none: 'font-mono', strong: 'font-semibold text-white' },
    },
});

type Props = VariantProps<typeof amountVariants> & {
    mint: string;
    /** Applies the scaled UI amount multiplier of the mint, which is `undefined` while it is not known. */
    toAmount: (multiplier: string | undefined) => BigNumber.Value;
    isInFailure?: boolean;
};

/** A token amount in a sentence, then its token. */
export function InlineTokenAmount({ emphasis, mint, toAmount, isInFailure = false }: Props) {
    const multiplier = getAmountMultiplier(useScaledUiAmountMultiplier(mint));
    const Amount = emphasis === 'strong' ? 'strong' : 'span';
    const TokenAddress = isInFailure ? FailedSentenceAddress : InlineAddress;

    return (
        <>
            <Amount className={amountVariants({ emphasis })}>{formatUiAmount(toAmount(multiplier))}</Amount>{' '}
            <TokenAddress pubkey={new PublicKey(mint)} link fetchTokenLabelInfo />
        </>
    );
}
