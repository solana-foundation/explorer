import type { RpcMemo } from '@entities/transaction-data';

const MAX_PREVIEW_MEMOS = 5;

export function previewMemos(memos: RpcMemo[]): { visible: RpcMemo[]; hiddenCount: number } {
    const visible = memos.slice(0, MAX_PREVIEW_MEMOS);
    return { hiddenCount: memos.length - visible.length, visible };
}
