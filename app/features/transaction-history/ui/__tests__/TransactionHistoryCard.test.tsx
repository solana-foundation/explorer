import { DEFAULT_ADDRESS, DEFAULT_SIGNATURE } from '@__fixtures__/gen';
import { FetchStatus } from '@providers/cache';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ClusterProvider } from '@/app/providers/cluster';

import type { HistoryRow } from '../../lib/types';
import { TransactionHistoryCard } from '../TransactionHistoryCard';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

vi.mock('../../model/use-account-history', () => ({
    useAccountHistory: () => ({
        data: { fetched: [{ ...HISTORY_ROW, memo }], foundOldest: true },
        status: FetchStatus.Fetched,
    }),
    useHistoryFiltersSupported: () => true,
    useResetAccountHistory: () => () => {},
}));

vi.mock('../../model/use-fetch-account-history', () => ({
    useFetchAccountHistory: () => () => {},
}));

vi.mock('../../model/use-resolved-row-transaction', () => ({
    useResolvedRowTransaction: () => ({ status: 'loading' }),
}));

let memo: string;

const HISTORY_ROW: HistoryRow = {
    blockTime: 1_764_573_015,
    confirmationStatus: 'finalized',
    err: null,
    memo: null,
    signature: DEFAULT_SIGNATURE,
    slot: 312_456_789,
};

describe('TransactionHistoryCard', () => {
    it('should show one numbered Memo row per memo on the phone card', async () => {
        memo = '[2] ok; [2] hi';
        renderCard();

        await waitFor(() => expect(field('Memo 1', 'ok')).toBeInTheDocument());
        expect(field('Memo 2', 'hi')).toBeInTheDocument();
        expect(screen.queryByText(content => content.endsWith('more'))).not.toBeInTheDocument();
    });

    it('should show the first 5 memos and the count of the other memos on the phone card', () => {
        memo = '[2] m1; [2] m2; [2] m3; [2] m4; [2] m5; [2] m6; [2] m7';
        renderCard();

        expect(field('Memo 5', 'm5')).toBeInTheDocument();
        expect(screen.queryByText('m6')).not.toBeInTheDocument();
        // The desktop row and the phone card each show the count.
        expect(screen.getAllByText('+2 more')).toHaveLength(2);
    });
});

function renderCard(): void {
    render(
        <ClusterProvider>
            <TransactionHistoryCard address={DEFAULT_ADDRESS} />
        </ClusterProvider>,
    );
}

function field(label: string, value: string): HTMLElement {
    return screen.getByText((_, element) => element?.textContent === label + value);
}
