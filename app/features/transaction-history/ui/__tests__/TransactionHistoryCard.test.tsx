import { DEFAULT_ADDRESS, DEFAULT_SIGNATURE } from '@__fixtures__/gen';
import { FetchStatus } from '@providers/cache';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ClusterProvider } from '@/app/providers/cluster';

import type { HistoryRow } from '../../lib/types';
import { TransactionHistoryCard } from '../TransactionHistoryCard';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

vi.mock('../../model/use-account-history', () => ({
    useAccountHistory: () => ({ data: { fetched: [HISTORY_ROW], foundOldest: true }, status: FetchStatus.Fetched }),
    useHistoryFiltersSupported: () => true,
    useResetAccountHistory: () => () => {},
}));

vi.mock('../../model/use-fetch-account-history', () => ({
    useFetchAccountHistory: () => () => {},
}));

vi.mock('../../model/use-resolved-row-transaction', () => ({
    useResolvedRowTransaction: () => ({ status: 'loading' }),
}));

const HISTORY_ROW: HistoryRow = {
    blockTime: 1_764_573_015,
    confirmationStatus: 'finalized',
    err: null,
    memo: '[2] ok; [2] hi',
    signature: DEFAULT_SIGNATURE,
    slot: 312_456_789,
};

describe('TransactionHistoryCard', () => {
    it('should show one numbered Memo row per memo on the phone card', () => {
        render(
            <ClusterProvider>
                <TransactionHistoryCard address={DEFAULT_ADDRESS} />
            </ClusterProvider>,
        );

        expect(field('Memo 1', 'ok')).toBeInTheDocument();
        expect(field('Memo 2', 'hi')).toBeInTheDocument();
    });
});

function field(label: string, value: string): HTMLElement {
    return screen.getByText((_, element) => element?.textContent === label + value);
}
