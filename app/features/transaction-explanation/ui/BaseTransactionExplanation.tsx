import { FailedSentenceAddress } from '@components/common/FailedSentenceAddress';
import { InlineAddress } from '@components/common/InlineAddress';
import { Button } from '@components/shared/ui/button';
import { formatUiAmount } from '@entities/token-amount';
import { PublicKey } from '@solana/web3.js';
import { pluralUnits } from '@utils/index';
import type { ReactNode } from 'react';
import { Zap } from 'react-feather';

import { SOL_SYMBOL } from '@/app/shared/lib/sol-symbol';
import { Card } from '@/app/shared/ui/Card';
import getInstructionCardScrollAnchorId from '@/app/utils/get-instruction-card-scroll-anchor-id';

import type { ExplanationResult, UnavailableReason } from '../api/fetch-explanation';
import type { Explanation, Segment } from '../model/explanation';
import { ExplanationTokenAmount } from './ExplanationTokenAmount';

export type ExplanationCardState =
    { status: 'idle' } | { status: 'waiting' } | { status: 'loading' } | ExplanationResult;

type Props = {
    state: ExplanationCardState;
    instructionCount: number | undefined;
    onExplain: () => void;
};

const REASON_TEXT: Record<UnavailableReason, string> = {
    error: 'The explanation did not load.',
    outdated: 'This page is out of date. Reload the page to explain this transaction.',
    paused: 'Explanations are paused. Try again later.',
    'rate-limited': 'Too many requests. Try again in a minute.',
    refused: 'The Explorer could not verify this browser, so it cannot explain the transaction.',
    rejected: 'The Explorer could not explain this transaction.',
    'too-large': 'This transaction is too large to explain.',
};

// A second request can give another answer. A rejected answer stays in the browser cache, so a retry reads it again.
const RETRYABLE_REASONS: readonly UnavailableReason[] = ['error', 'paused', 'rate-limited'];

export function BaseTransactionExplanation({ state, instructionCount, onExplain }: Props) {
    return (
        <Card ui="dashkit" marginBottom="none">
            <div className="flex flex-col gap-3 p-4" aria-live="polite">
                <Content state={state} instructionCount={instructionCount} onExplain={onExplain} />
            </div>
        </Card>
    );
}

function Content({ state, instructionCount, onExplain }: Props) {
    switch (state.status) {
        case 'idle':
        case 'waiting':
            return (
                <StatusRow
                    text={
                        state.status === 'waiting'
                            ? 'The Explorer can explain this transaction when it is finalized.'
                            : 'Explain this transaction'
                    }
                >
                    <ExplainButton label="Explain" disabled={state.status === 'waiting'} onClick={onExplain} />
                </StatusRow>
            );
        case 'loading':
            return (
                <StatusRow
                    text={
                        instructionCount === undefined
                            ? 'Reading the transaction…'
                            : `Reading ${pluralUnits(instructionCount, 'instruction')}…`
                    }
                />
            );
        case 'unavailable':
            return (
                <StatusRow text={REASON_TEXT[state.reason]}>
                    {RETRYABLE_REASONS.includes(state.reason) && <ExplainButton label="Retry" onClick={onExplain} />}
                </StatusRow>
            );
        case 'ready':
            return <ExplanationText explanation={state.explanation} />;
    }
}

function StatusRow({ text, children }: { text: string; children?: ReactNode }) {
    return (
        // The height of a `sm` button, so the text does not move when the button disappears
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-white">
                {/* Centred on the line box, the icon hangs below the baseline; the margin moves it up by half a pixel. */}
                <Zap size={14} className="-mt-px" aria-hidden />
                {text}
            </span>
            {children}
        </div>
    );
}

function ExplainButton({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
    return (
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClick}>
            {label}
        </Button>
    );
}

const KIND_TITLE: Record<Explanation['kind'], string> = {
    deploy: 'Program deploy',
    mint: 'Mint',
    other: 'Transaction',
    stake: 'Stake',
    swap: 'Swap',
    transfer: 'Transfer',
    vote: 'Vote',
};

function ExplanationText({ explanation }: { explanation: Explanation }) {
    const { failure, headline, note, steps } = explanation;
    return (
        <>
            <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-outer-space-300">
                    {KIND_TITLE[explanation.kind]}
                </div>
                <div className="m-0 text-base text-white">
                    <Segments segments={headline} />
                </div>
            </div>
            {failure && (
                <div className="m-0 text-destructive">
                    <Segments segments={failure} isFailure />
                </div>
            )}
            {steps.length > 0 && (
                <ul className="m-0 flex list-disc flex-col gap-1 pl-4">
                    {steps.map((step, index) => (
                        // The steps of one answer never reorder, and two steps can hold the same text.
                        <li key={index}>
                            <Segments segments={step.segments} />{' '}
                            {step.instructions.map(number => (
                                <a
                                    key={number}
                                    className="ml-1"
                                    href={`#${getInstructionCardScrollAnchorId([number])}`}
                                >
                                    #{number}
                                </a>
                            ))}
                        </li>
                    ))}
                </ul>
            )}
            {note && (
                <div className="m-0 text-sm text-outer-space-300">
                    <Segments segments={note} />
                </div>
            )}
            <p className="m-0 text-sm text-outer-space-300">
                AI-generated from on-chain data. Check it against the details below.
            </p>
        </>
    );
}

function Segments({ segments, isFailure = false }: { segments: Segment[]; isFailure?: boolean }) {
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
                        <strong className="font-semibold text-white">{formatUiAmount(amount.amount)}</strong>{' '}
                        {SOL_SYMBOL}
                    </>
                ) : (
                    <ExplanationTokenAmount amount={amount.amount} mint={amount.mint} isInFailure={isFailure} />
                )}
                ”
            </span>
        );
    });
}
