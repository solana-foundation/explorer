import { Timestamp } from '@components/shared/ui/timestamp';

import { MemoPreview } from './MemoPreview';

export function TimeWithMemos({ blockTime, memos }: { blockTime: number | null | undefined; memos: string[] }) {
    return (
        <div className="flex min-w-0 flex-col gap-1 text-sm">
            {blockTime ? <Timestamp unixTimestamp={blockTime} /> : <span className="text-outer-space-300">—</span>}
            {memos.length > 0 && (
                <div className="flex min-w-0 flex-col gap-1 text-outer-space-300">
                    {memos.map((memo, index) => (
                        // The key is the index because two memos can hold the same text.
                        <MemoPreview key={index} memo={memo} />
                    ))}
                </div>
            )}
        </div>
    );
}
