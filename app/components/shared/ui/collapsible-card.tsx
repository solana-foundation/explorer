// TODO(fsd): relocate this module to @shared or the appropriate feature/entity layer.
import { cn } from '@components/shared/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ReactNode, useState } from 'react';
import { ChevronDown } from 'react-feather';

import { Button } from '@/app/components/shared/ui/button';
import { BaseCard, BaseCardHeader, BaseCardTitle } from '@/app/shared/ui/Card';

type CollapsibleCardProps = {
    title: ReactNode;
    children: ReactNode;
    defaultExpanded?: boolean;
    className?: string;
    headerButtons?: ReactNode;
    collapsible?: boolean;
} & VariantProps<typeof headerVariants>;

export const CollapsibleCard = forwardRef<HTMLDivElement, CollapsibleCardProps>(
    ({ title, children, defaultExpanded = true, className, headerButtons, collapsible = true, density }, ref) => {
        const [expanded, setExpanded] = useState(defaultExpanded);

        return (
            <BaseCard
                ref={ref}
                ui="dashkit"
                className={className}
                style={{ scrollMarginTop: 'var(--sticky-header-height, 0px)' }}
            >
                <BaseCardHeader
                    ui="dashkit"
                    density={density}
                    className={cn(headerVariants({ density }), collapsible && !expanded && 'border-b-0')}
                >
                    <BaseCardTitle ui="dashkit" className="flex min-w-0 items-center [overflow-wrap:anywhere]">
                        {title}
                    </BaseCardTitle>
                    {headerButtons}
                    {collapsible && (
                        <Button
                            ui="dashkit"
                            variant="white"
                            size="sm"
                            aria-expanded={expanded}
                            aria-label={expanded ? 'Collapse' : 'Expand'}
                            className={collapseButtonVariants({ density })}
                            onClick={() => setExpanded(current => !current)}
                        >
                            <ChevronDown
                                size={16}
                                className={cn(
                                    'transition-transform duration-200 ease-in-out',
                                    // keep this writing. this is working in case parent has transform translate
                                    expanded && '[transform:rotate(180deg)]',
                                )}
                            />
                        </Button>
                    )}
                </BaseCardHeader>
                {collapsible ? (
                    <div
                        className={cn(
                            'grid transition-[grid-template-rows] duration-200 ease-in-out',
                            expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                        )}
                    >
                        <div className="overflow-hidden">{children}</div>
                    </div>
                ) : (
                    children
                )}
            </BaseCard>
        );
    },
);
CollapsibleCard.displayName = 'CollapsibleCard';

const headerVariants = cva('gap-2', {
    defaultVariants: { density: 'default' },
    variants: {
        density: {
            compact: '',
            default: 'h-auto min-h-[60px]',
        },
    },
});

const collapseButtonVariants = cva('flex items-center justify-center py-[5.3px] transition-colors', {
    defaultVariants: { density: 'default' },
    variants: {
        density: {
            compact: 'self-start',
            default: '',
        },
    },
});
