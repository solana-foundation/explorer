import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BaseTransactionHistoryCard, type TransactionHistoryRowView } from '../BaseTransactionHistoryCard';

describe('BaseTransactionHistoryCard', () => {
    it('should keep the refresh button usable after a refresh fails', () => {
        const { rerender } = render(card({ failed: false, fetching: false }));

        fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
        rerender(card({ failed: false, fetching: true }));
        rerender(card({ failed: true, fetching: false }));

        expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
        expect(screen.queryByText('Refreshed')).not.toBeInTheDocument();
    });

    it('should head the time column "Time / Memo" only when a row has a memo', () => {
        const { rerender } = render(
            card({ rows: [row({ blockTime: undefined, memos: [{ text: 'PAYOUT-EX-d19bd6ad', type: 'text' }] })] }),
        );
        expect(screen.getByText('Time / Memo')).toBeInTheDocument();

        rerender(card({ rows: [row({ blockTime: 1_718_000_000, memos: [] })] }));
        expect(screen.getByText('Time')).toBeInTheDocument();
    });
});

function card({
    fetching = false,
    failed = false,
    rows = [],
}: {
    fetching?: boolean;
    failed?: boolean;
    rows?: TransactionHistoryRowView[];
}) {
    return (
        <BaseTransactionHistoryCard
            rows={rows}
            fetching={fetching}
            failed={failed}
            foundOldest
            onRefresh={() => {}}
            onLoadMore={() => {}}
            renderRow={() => null}
        />
    );
}

function row(overrides: Pick<TransactionHistoryRowView, 'blockTime' | 'memos'>): TransactionHistoryRowView {
    return {
        signature: '2JgaFoExampleHistoryCardSignaturePlaceholderForStoriesZBbGUabcdefghijkmnop',
        slot: 312_456_789,
        status: 'success',
        ...overrides,
    };
}
