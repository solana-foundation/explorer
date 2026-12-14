import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RowTransactionState } from '../../model/use-row-transaction';
import { TransactionHistoryCard } from '../TransactionHistoryCard';

const address = '4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T';
const states = new Map<string, RowTransactionState>();
let params: URLSearchParams;
let supported: boolean;

vi.mock('next/navigation', () => ({
    usePathname: () => `/address/${address}`,
    useRouter: () => ({
        replace: (href: string) => {
            params = new URL(href, 'https://example.com').searchParams;
        },
    }),
    useSearchParams: () => params,
}));
vi.mock('../../model/use-account-history', () => ({
    useAccountHistory: () => ({
        data: {
            fetched: Array.from(states.keys(), signature => ({ err: null, signature, slot: 42 })),
            foundOldest: true,
        },
    }),
    useHistoryFiltersSupported: () => supported,
    useResetAccountHistory: () => vi.fn(),
}));
vi.mock('../../model/use-fetch-account-history', () => ({ useFetchAccountHistory: () => vi.fn() }));
vi.mock('../../model/use-resolved-row-transaction', () => ({
    useResolvedRowTransaction: (signature: string, enabled: boolean) =>
        enabled ? states.get(signature) : { status: 'loading' },
}));
vi.mock('@shared/lib/visibility', () => ({ useVisibility: () => ({ isVisible: false }) }));
vi.mock('@shared/lib/use-breakpoint', () => ({ useBreakpoint: () => ({ isLg: false }) }));
vi.mock('@components/common/Signature', () => ({ Signature: ({ signature }: { signature: string }) => signature }));
vi.mock('@components/common/Slot', () => ({ Slot: () => null }));

function loaded(version: 'legacy' | 0): RowTransactionState {
    return { messageBytes: new Uint8Array(), status: 'loaded', summaries: [], version };
}

const emptyMessage = 'No v0 transactions found in the loaded history';

describe('TransactionHistoryCard version filter', () => {
    beforeEach(() => {
        params = new URLSearchParams('version=0');
        supported = true;
        states.clear();
    });

    it('should restore all rows and clear version when the endpoint falls back to signature history', () => {
        states.set('legacy-signature', loaded('legacy'));
        const { rerender } = render(<TransactionHistoryCard address={address} />);
        expect(screen.queryByText('legacy-signature')).not.toBeInTheDocument();

        supported = false;
        rerender(<TransactionHistoryCard address={address} />);

        expect(screen.getAllByText('legacy-signature').length).toBeGreaterThan(0);
        expect(params.has('version')).toBe(false);
    });

    it('should ignore the version in the URL when gTFA is disabled for the address', () => {
        states.set('legacy-signature', loaded('legacy'));
        render(<TransactionHistoryCard address="So11111111111111111111111111111111111111112" />);

        expect(screen.getAllByText('legacy-signature').length).toBeGreaterThan(0);
        expect(screen.queryByRole('button', { name: 'Clear version filter' })).not.toBeInTheDocument();
    });

    it('should keep only v0 rows after applying the version filter', () => {
        params = new URLSearchParams();
        states.set('v0-signature', loaded(0));
        states.set('legacy-signature', loaded('legacy'));
        const { rerender } = render(<TransactionHistoryCard address={address} />);

        expect(screen.getAllByText('v0-signature').length).toBeGreaterThan(0);
        expect(screen.getAllByText('legacy-signature').length).toBeGreaterThan(0);

        fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
        fireEvent.change(screen.getByLabelText('Transaction Version'), { target: { value: '0' } });
        fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
        rerender(<TransactionHistoryCard address={address} />);

        expect(screen.getAllByText('v0-signature').length).toBeGreaterThan(0);
        expect(screen.queryByText('legacy-signature')).not.toBeInTheDocument();
    });

    it('should show only matching signatures and restore hidden rows when the version chip is cleared', () => {
        states.set('v0-signature', loaded(0));
        states.set('legacy-signature', loaded('legacy'));
        const { rerender } = render(<TransactionHistoryCard address={address} />);

        expect(screen.getAllByText('v0-signature').length).toBeGreaterThan(0);
        expect(screen.queryByText('legacy-signature')).not.toBeInTheDocument();
        expect(screen.getByText(emptyMessage).matches(':only-child')).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: 'Clear version filter' }));
        rerender(<TransactionHistoryCard address={address} />);

        expect(screen.getAllByText('legacy-signature').length).toBeGreaterThan(0);
        expect(screen.getAllByText('v0-signature').length).toBeGreaterThan(0);
        expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
    });

    it('should keep a pending signature hidden until its version matches', () => {
        states.set('pending-signature', { status: 'loading' });
        const { rerender } = render(<TransactionHistoryCard address={address} />);

        expect(screen.getByText('Checking transaction versions…')).toBeInTheDocument();
        expect(screen.queryByText('pending-signature')).not.toBeInTheDocument();
        expect(screen.getByText(emptyMessage).matches(':only-child')).toBe(false);

        states.set('pending-signature', loaded(0));
        rerender(<TransactionHistoryCard address={address} />);
        expect(screen.queryByText('Checking transaction versions…')).not.toBeInTheDocument();
        expect(screen.getAllByText('pending-signature').length).toBeGreaterThan(0);
    });

    it('should offer retry for a failed check and show the empty message when the retry finds no match', () => {
        const retry = vi.fn(() => states.set('failed-signature', loaded('legacy')));
        states.set('failed-signature', { retry, status: 'failed' });
        const { rerender } = render(<TransactionHistoryCard address={address} />);

        expect(screen.queryByText('failed-signature')).not.toBeInTheDocument();
        expect(screen.getByText(emptyMessage).matches(':only-child')).toBe(false);
        const button = screen.getByRole('button', { name: 'Retry version check for failed-s…' });
        fireEvent.click(button);
        expect(retry).toHaveBeenCalledOnce();
        rerender(<TransactionHistoryCard address={address} />);

        expect(button).not.toBeInTheDocument();
        expect(screen.queryByText('failed-signature')).not.toBeInTheDocument();
        // Tailwind's only:block reveals the message when no row or pending check remains.
        const message = screen.getByText(emptyMessage);
        expect(message).toHaveClass('hidden', 'only:block');
        expect(message.matches(':only-child')).toBe(true);
    });
});
