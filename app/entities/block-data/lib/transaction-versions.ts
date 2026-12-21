import type { TransactionVersion } from '@explorer/parsers/transaction';

import { type BlockData, isBlockTransaction } from '../model/types';

// One version's slice of a block: how many transactions carried it, and what fraction of the
// block they are. `share` is a fraction in [0, 1]; formatting it is the renderer's business.
export type BlockTransactionVersionEntry = {
    count: number;
    label: string;
    share: number;
    version: TransactionVersion;
};

export type BlockTransactionVersionSummary = {
    entries: BlockTransactionVersionEntry[];
    incomplete: boolean;
    total: number;
};

export const BLOCK_TRANSACTION_VERSIONS: { label: string; version: TransactionVersion }[] = [
    { label: 'Legacy', version: 'legacy' },
    { label: 'v0', version: 0 },
    { label: 'v1', version: 1 },
    { label: 'v2', version: 2 },
];

// Counts the message versions in a block so the overview can show the mix rather than a bare
// transaction total. Every known version is returned, including the ones with no transactions, so
// the breakdown keeps a stable shape from block to block.
export function summarizeBlockTransactionVersions(block: BlockData): BlockTransactionVersionSummary {
    const counts = new Map<TransactionVersion, number>();
    for (const tx of block.transactions) {
        if (!isBlockTransaction(tx)) continue;
        const { version } = tx.parsedTransaction;
        counts.set(version, (counts.get(version) ?? 0) + 1);
    }

    const total = Array.from(counts.values()).reduce((sum, count) => sum + count, 0);
    const entries = BLOCK_TRANSACTION_VERSIONS.map(({ label, version }) => {
        const count = counts.get(version) ?? 0;
        return { count, label, share: total === 0 ? 0 : count / total, version };
    });

    return { entries, incomplete: total !== block.transactions.length, total };
}
