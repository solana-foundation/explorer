import { type RpcMemo, toMemoDisplayText } from '@entities/transaction-data';

export function MemoPreview({ memo }: { memo: RpcMemo }) {
    if (memo.type === 'notUtf8') return <MemoNotUtf8 />;
    const text = toMemoDisplayText(memo.text);
    return (
        <span className="line-clamp-2 min-w-0 break-words" title={text}>
            {text}
        </span>
    );
}

export function MemoNotUtf8() {
    return <span className="italic text-outer-space-300">not UTF-8</span>;
}

export function HiddenMemoCount({ count }: { count: number }) {
    return <span className="italic text-outer-space-300">+{count} more</span>;
}
