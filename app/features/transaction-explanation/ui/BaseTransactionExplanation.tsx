import { Button } from '@components/shared/ui/button';
import { pluralUnits } from '@utils/index';
import { cva } from 'class-variance-authority';
import type { ReactNode } from 'react';

import { cn } from '@/app/components/shared/utils';
import { ROW_PADDING } from '@/app/shared/ui/spacing';

import type { UnavailableReason } from '../api/fetch-explanation';
import type { ExplanationState } from '../model/use-transaction-explanation';
import { ExplainIcon } from './ExplainIcon';
import { ExplanationText } from './ExplanationText';

const panelVariants = cva('grid transition-[grid-template-rows,margin,opacity] duration-200 ease-in-out', {
    variants: {
        open: {
            // The negative margin cancels one `gap-3` of the OverviewCard, so a closed panel takes no space.
            false: '-mt-3 grid-rows-[0fr] opacity-0',
            true: 'grid-rows-[1fr] opacity-100',
        },
    },
});

type Props = {
    state: ExplanationState;
    isOpen: boolean;
    panelId: string;
    instructionCount: number | undefined;
    onRetry: () => void;
};

const REASON_TEXT: Record<UnavailableReason, string> = {
    error: 'The explanation did not load.',
    'invalid-body': 'The explanation did not load.',
    outdated: 'This page is out of date. Reload the page to explain this transaction.',
    paused: 'Explanations are paused. Try again later.',
    'rate-limited': 'Too many requests. Try again in a minute.',
    refused: 'The Explorer could not verify this browser, so it cannot explain the transaction.',
    rejected: 'The Explorer could not explain this transaction.',
    'too-large': 'This transaction is too large to explain.',
};

// A second request can give another answer. A rejected answer stays in the browser cache, so a retry reads it again.
const RETRYABLE_REASONS: readonly UnavailableReason[] = ['error', 'invalid-body', 'paused', 'rate-limited'];

export function BaseTransactionExplanation({ state, isOpen, panelId, instructionCount, onRetry }: Props) {
    return (
        <div id={panelId} className={panelVariants({ open: isOpen })}>
            <div
                className="min-h-0 overflow-hidden"
                aria-live="polite"
                inert={!isOpen}
                data-testid="transaction-explanation-panel"
            >
                {state.status !== 'idle' && state.status !== 'waiting' && (
                    <section
                        aria-label="Explanation"
                        className={cn(
                            'rounded-lg border border-solid border-[#7d55d9] bg-outer-space-900',
                            ROW_PADDING,
                        )}
                    >
                        <Content state={state} instructionCount={instructionCount} onRetry={onRetry} />
                    </section>
                )}
            </div>
        </div>
    );
}

type ContentProps = Pick<Props, 'instructionCount' | 'onRetry'> & {
    state: Exclude<ExplanationState, { status: 'idle' | 'waiting' }>;
};

function Content({ state, instructionCount, onRetry }: ContentProps) {
    switch (state.status) {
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
                    {RETRYABLE_REASONS.includes(state.reason) && (
                        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                            Retry
                        </Button>
                    )}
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
            <span className="flex items-center gap-2 text-sm text-white">
                <ExplainIcon size={14} className="shrink-0 text-[#a98bf0]" />
                {text}
            </span>
            {children}
        </div>
    );
}
