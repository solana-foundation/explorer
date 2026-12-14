import { Timestamp } from '@components/shared/ui/timestamp';
import type { RpcMemo } from '@entities/transaction-data';

import { previewMemos } from '../lib/preview-memos';
import { HiddenMemoCount, MemoPreview } from './MemoPreview';

export function TimeWithMemos({ blockTime, memos }: { blockTime: number | null | undefined; memos: RpcMemo[] }) {
    const { visible, hiddenCount } = previewMemos(memos);
    return (
        <div className="flex min-w-0 flex-col gap-1 text-sm">
            {blockTime ? <Timestamp unixTimestamp={blockTime} /> : <span className="text-outer-space-300">—</span>}
            {memos.length > 0 && (
                <div className="flex min-w-0 flex-col gap-1 text-outer-space-300">
                    {visible.map((memo, index) => (
                        // The key is the index because two memos can hold the same text.
                        <MemoPreview key={index} memo={memo} />
                    ))}
                    {hiddenCount > 0 && <HiddenMemoCount count={hiddenCount} />}
                </div>
            )}
        </div>
    );
}
