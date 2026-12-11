import { toMemoDisplayText } from '@entities/transaction-data';

export function MemoPreview({ memo }: { memo: string }) {
    const text = toMemoDisplayText(memo);
    return (
        <span className="line-clamp-2 min-w-0 break-words" title={text}>
            {text}
        </span>
    );
}
