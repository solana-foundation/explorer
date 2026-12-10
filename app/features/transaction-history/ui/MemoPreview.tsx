export function MemoPreview({ memo }: { memo: string }) {
    return (
        <span className="line-clamp-2 min-w-0 break-words" title={memo}>
            {memo}
        </span>
    );
}
