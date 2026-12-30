import { FailedSentenceAddress } from '@components/common/FailedSentenceAddress';
import { InlineAddress } from '@components/common/InlineAddress';
import { formatUiAmount } from '@entities/token-amount';
import { PublicKey } from '@solana/web3.js';

import { SOL_SYMBOL } from '@/app/shared/lib/sol-symbol';

import type { Segment } from '../model/explanation';
import { ExplanationTokenAmount } from './ExplanationTokenAmount';

export function ExplanationSegments({ segments, isFailure = false }: { segments: Segment[]; isFailure?: boolean }) {
    const SentenceAddress = isFailure ? FailedSentenceAddress : InlineAddress;
    return segments.map((segment, index) => {
        // The segments of one sentence never reorder, and two segments can hold the same value.
        if (segment.type === 'text') return <span key={index}>{segment.text}</span>;
        if (segment.type === 'address')
            return <SentenceAddress key={index} pubkey={new PublicKey(segment.address)} link fetchTokenLabelInfo />;
        const { amount } = segment;
        return (
            // The quotes show where the amount starts, so text of the model such as `1/` does not read as a part of it.
            <span key={index}>
                “
                {amount.asset === 'sol' ? (
                    <>
                        <span className="font-mono">{formatUiAmount(amount.amount)}</span> {SOL_SYMBOL}
                    </>
                ) : (
                    <ExplanationTokenAmount amount={amount.amount} mint={amount.mint} isInFailure={isFailure} />
                )}
                ”
            </span>
        );
    });
}
