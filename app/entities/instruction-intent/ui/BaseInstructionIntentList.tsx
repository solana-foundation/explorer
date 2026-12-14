import { cn } from '@components/shared/utils';
import { ROW_PADDING } from '@shared/ui/spacing';
import { pluralUnits } from '@utils/index';
import { cva } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { ChevronDown } from 'react-feather';

const revealVariants = cva('grid transition-[grid-template-rows,opacity] duration-200 ease-in-out', {
    variants: { open: { false: 'grid-rows-[0fr] opacity-0', true: 'grid-rows-[1fr] opacity-100' } },
});

type BaseInstructionIntentListProps = PropsWithChildren<{
    ixsCount: number;
    open: boolean;
    listId: string;
    onToggle: () => void;
}>;

export function BaseInstructionIntentList({
    ixsCount,
    open,
    listId,
    onToggle,
    children,
}: BaseInstructionIntentListProps) {
    return (
        <div
            // The list ends its card, so it takes the bottom radius of the dashkit BaseCardFooter
            className={cn('flex flex-col rounded-b-[7px] bg-dark-background', ROW_PADDING)}
            data-testid="instruction-intent-list"
        >
            <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                className="group flex min-h-9 w-full cursor-pointer items-start justify-between gap-3 border-0 bg-transparent p-0 text-left"
                onClick={onToggle}
                data-testid="instruction-intent-list-toggle"
            >
                <span className="flex flex-col">
                    <span className="text-sm font-medium text-white">What this transaction does</span>
                    <span className="text-xs text-outer-space-300" data-testid="instruction-intent-list-count">
                        {pluralUnits(ixsCount, 'instruction')}
                    </span>
                </span>
                <ChevronDown
                    aria-hidden
                    size={16}
                    className="mt-0.5 shrink-0 text-outer-space-300 transition-transform duration-200 ease-in-out group-aria-expanded:rotate-180"
                />
            </button>
            <div className={revealVariants({ open })}>
                <div className="min-h-0 overflow-hidden" inert={!open}>
                    <ol
                        id={listId}
                        className="m-0 grid list-none grid-cols-[max-content_1fr] gap-x-1.5 p-0 pt-1.5"
                        aria-live="polite"
                    >
                        {children}
                    </ol>
                    <p className="m-0 pt-1.5 text-xs text-outer-space-300">
                        Intents may use current account data, which can differ from the time of this transaction.
                    </p>
                </div>
            </div>
        </div>
    );
}
