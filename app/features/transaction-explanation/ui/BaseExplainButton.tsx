import { InfoTooltip } from '@components/common/InfoTooltip';
import { Button } from '@components/shared/ui/button';
import { cva } from 'class-variance-authority';
import { ChevronDown } from 'react-feather';

import { cn } from '@/app/components/shared/utils';

import type { ExplanationState } from '../model/use-transaction-explanation';
import { ExplainIcon } from './ExplainIcon';

// The buttons of the Summary header need 354px. A narrower screen keeps only the label of this one, so they fit from 320px.
const NARROW_HIDDEN = '[@media(max-width:353px)]:hidden';

const chevronVariants = cva(`transition-transform duration-200 ease-in-out ${NARROW_HIDDEN}`, {
    variants: { open: { false: '', true: 'rotate-180' } },
});

type Props = {
    state: ExplanationState;
    isOpen: boolean;
    panelId: string;
    onToggle: () => void;
};

export function BaseExplainButton({ state, isOpen, panelId, onToggle }: Props) {
    const isWaiting = state.status === 'waiting';
    const hasPanel = !isWaiting && state.status !== 'idle';
    return (
        <InfoTooltip
            text={isWaiting ? 'The Explorer can explain this transaction when it is finalized.' : ''}
            withHelpIcon={false}
        >
            <Button
                type="button"
                variant="violet-glow"
                size="sm"
                aria-controls={panelId}
                aria-expanded={isOpen}
                disabled={isWaiting}
                onClick={onToggle}
            >
                <ExplainIcon className={cn('text-[#a98bf0]', NARROW_HIDDEN)} />
                Explain
                {hasPanel && <ChevronDown aria-hidden className={chevronVariants({ open: isOpen })} />}
            </Button>
        </InfoTooltip>
    );
}
