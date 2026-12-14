import { gen } from '@__fixtures__/gen';
import type { AccountHistory } from '@features/transaction-history/lib/types';
import { type CacheEntry, FetchStatus } from '@providers/cache';
import { mockAccountHistory, mockConfirmedSignatureInfo } from '@storybook-config/__fixtures__/account-history';
import { MockAccountsProvider } from '@storybook-config/__mocks__/MockAccountsProvider';
import { MockClusterProvider } from '@storybook-config/__mocks__/MockClusterProvider';
import { MockHistoryProvider } from '@storybook-config/__mocks__/MockHistoryProvider';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TokenTransfersCard } from '../TokenTransfersCard';

const enableTransactionFetches = vi.hoisted(() => vi.fn());
const fetchAccountHistory = vi.hoisted(() => vi.fn());
const fetchUnfetchedTransactions = vi.hoisted(() => vi.fn());
const retryFailedTransactions = vi.hoisted(() => vi.fn());
vi.mock('@features/transaction-history/model/use-fetch-account-history', () => ({
    useEnableTransactionFetches: enableTransactionFetches,
    useFetchAccountHistory: () => fetchAccountHistory,
    useFetchUnfetchedTransactions: () => fetchUnfetchedTransactions,
    useRetryFailedTransactions: () => retryFailedTransactions,
}));
vi.mock('@entities/token-info', () => ({
    useTokenInfo: () => ({ isLoading: false, kind: 'idle', tokenInfo: undefined }),
}));

const ADDRESS = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';

beforeEach(() => vi.clearAllMocks());

describe('TokenTransfersCard', () => {
    it('should count the rows whose fetch failed, and retry their transactions without a refresh on Retry', async () => {
        const failed = [1, 2].map(seed => mockConfirmedSignatureInfo({ signature: gen.signature(seed) }));
        renderCard({
            failedTransactionSignatures: new Set(failed.map(row => row.signature)),
            fetched: [...failed, mockConfirmedSignatureInfo({ signature: gen.signature(3) })],
        });

        expect(screen.getByText('Failed to load 2 of 3 transactions')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Retry the failed transactions' }));

        expect(retryFailedTransactions.mock.calls).toEqual([[ADDRESS]]);
        expect(fetchAccountHistory).not.toHaveBeenCalled();
    });

    it('should enable the transaction fetches of its address', () => {
        renderCard({ fetched: [mockConfirmedSignatureInfo()] });

        expect(enableTransactionFetches).toHaveBeenCalledWith(ADDRESS);
    });

    it('should fetch on mount, without a refresh, the unfetched transactions of a cached history', () => {
        renderCard({ fetched: [mockConfirmedSignatureInfo()] });

        expect(fetchUnfetchedTransactions.mock.calls).toEqual([[ADDRESS]]);
        expect(fetchAccountHistory).not.toHaveBeenCalled();
    });

    it('should refresh, without fetching transactions, once a filtered list is cached', () => {
        const { rerender } = renderCard({ fetched: [mockConfirmedSignatureInfo()] });
        vi.clearAllMocks();

        rerender({ fetched: [mockConfirmedSignatureInfo()], filtered: true });

        expect(fetchAccountHistory.mock.calls).toEqual([[ADDRESS, true]]);
        expect(fetchUnfetchedTransactions).not.toHaveBeenCalled();
    });

    it('should refresh on mount when no history is cached', () => {
        renderCard();

        expect(fetchAccountHistory.mock.calls).toEqual([[ADDRESS, true]]);
        expect(fetchUnfetchedTransactions).not.toHaveBeenCalled();
    });

    it('should show the loading text while the transactions load', () => {
        renderCard({ fetched: [mockConfirmedSignatureInfo()], status: FetchStatus.Fetching });

        expect(screen.getAllByText('Loading token transfers')).not.toHaveLength(0);
    });
});

type CachedHistory = Partial<AccountHistory> & { status?: FetchStatus };

function renderCard(history?: CachedHistory): { rerender: (next: CachedHistory) => void } {
    const { rerender } = render(cardWithHistory(history));
    return { rerender: next => rerender(cardWithHistory(next)) };
}

function cardWithHistory(history: CachedHistory | undefined): ReactElement {
    const entries: Record<string, CacheEntry<AccountHistory>> = history
        ? { [ADDRESS]: { ...mockAccountHistory(history), status: history.status ?? FetchStatus.Fetched } }
        : {};
    return (
        <MockClusterProvider>
            <MockAccountsProvider>
                <MockHistoryProvider history={entries}>
                    <TokenTransfersCard address={ADDRESS} />
                </MockHistoryProvider>
            </MockAccountsProvider>
        </MockClusterProvider>
    );
}
