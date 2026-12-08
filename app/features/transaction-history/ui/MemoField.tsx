import { Tooltip, TooltipContent, TooltipTrigger } from '@components/shared/ui/tooltip';
import { CopyButton } from '@shared/ui/CopyButton';

export function MemoField({ memo, truncateLength = 25 }: { memo: string | null; truncateLength?: number }) {
    if (!memo) return <span className="text-sm text-outer-space-300">---</span>;

    // eslint-disable-next-line no-restricted-syntax -- Strip the leading RPC length marker without touching bracketed text in the memo.
    const text = memo.replace(/^\[\d+\] /, '');

    const characters = Array.from(text);
    return (
        <div className="flex min-w-0 items-center gap-1 text-sm text-outer-space-300">
            {text.trim() && characters.length > truncateLength ? (
                <Tooltip>
                    <TooltipTrigger className="min-w-0 whitespace-pre-wrap break-words border-0 bg-transparent p-0 text-left text-inherit underline decoration-dotted underline-offset-4">
                        {characters.slice(0, truncateLength).join('')}…
                    </TooltipTrigger>
                    <TooltipContent className="max-w-[min(20rem,85vw)] whitespace-pre-wrap break-words text-left">
                        {text}
                    </TooltipContent>
                </Tooltip>
            ) : (
                <span className="min-w-0 whitespace-pre-wrap break-words">{text.trim() ? text : '---'}</span>
            )}
            <CopyButton className="shrink-0" noun="memo" size="icon-sm" value={memo} variant="quiet" />
        </div>
    );
}
