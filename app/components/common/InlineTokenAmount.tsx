import { Tooltip, TooltipContent, TooltipTrigger } from '@components/shared/ui/tooltip';
import { formatUiAmount } from '@entities/token-amount';
import { useTokenInfo } from '@entities/token-info';
import { getAmountMultiplier, useScaledUiAmountMultiplier } from '@providers/accounts/tokens';
import { useCluster } from '@providers/cluster';
import { PublicKey } from '@solana/web3.js';
import type { BigNumber } from 'bignumber.js';
import { cva, type VariantProps } from 'class-variance-authority';
import { Info } from 'react-feather';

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

/** A token amount in a sentence, then its token, which is marked when the token list does not verify it. */
export function InlineTokenAmount({ emphasis, mint, toAmount, isInFailure = false }: Props) {
    const multiplier = getAmountMultiplier(useScaledUiAmountMultiplier(mint));
    const { cluster, genesisHash } = useCluster();
    const { tokenInfo } = useTokenInfo({ cluster, genesisHash, mint });
    const isUnverified = tokenInfo?.verified === false;
    const Amount = emphasis === 'strong' ? 'strong' : 'span';
    const TokenAddress = isInFailure ? FailedSentenceAddress : InlineAddress;

    return (
        <>
            <Amount className={amountVariants({ emphasis })}>{formatUiAmount(toAmount(multiplier))}</Amount>{' '}
            <TokenAddress
                pubkey={new PublicKey(mint)}
                link
                fetchTokenLabelInfo
                tone={isUnverified ? 'warning' : undefined}
            />
            {/* The creator of a token chooses its name, so an unverified one can copy the name of another token. */}
            {isUnverified && (
                <>
                    {' '}
                    <UnverifiedMark />
                </>
            )}
        </>
    );
}

function UnverifiedMark() {
    return (
        <Tooltip>
            <TooltipTrigger
                aria-label={UNVERIFIED}
                className="inline-flex cursor-help border-0 bg-transparent p-0 align-[-2px] text-yellow-500"
            >
                <Info size={14} />
            </TooltipTrigger>
            <TooltipContent>{UNVERIFIED}</TooltipContent>
        </Tooltip>
    );
}

const UNVERIFIED = 'Unverified';
