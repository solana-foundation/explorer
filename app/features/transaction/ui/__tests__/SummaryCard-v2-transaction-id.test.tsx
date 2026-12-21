import { V2_INDEX_KEY, V2_TRANSACTION_ID } from '@entities/transaction-data/__fixtures__/wire-transactions';
import { FetchStatus } from '@providers/cache';
import { mockRawTransactionDetails } from '@storybook-config/__fixtures__/transactions';
import { screen } from '@testing-library/react';

import { byLabelText } from '../__fixtures__/by-label-text';
import { renderSummaryCard } from '../__fixtures__/render-summary-card';
import { DEFAULT_SIGNATURE, MOCK_PARSED_V2_TX, MOCK_RAW_V2_TX } from '../__fixtures__/transaction';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

// A plain label renders as a bare text cell; an `InfoTooltip` label wraps the text with a help-icon span,
// so the matched element has at least one child element.
function hasTooltip(label: string): boolean {
    return screen.getByText(byLabelText(label)).children.length > 0;
}

describe('SummaryCard v2 transaction rows', () => {
    it.each([
        ['the base58 index key', V2_INDEX_KEY],
        ['the hex transaction ID', V2_TRANSACTION_ID],
    ])('should render only the transaction ID of a v2 transaction when the path holds %s', async (_, signature) => {
        renderSummaryCard({ parsed: MOCK_PARSED_V2_TX, raw: MOCK_RAW_V2_TX, signature });

        expect(await screen.findByText(byLabelText('Transaction ID'))).toBeInTheDocument();
        expect(hasTooltip('Transaction ID')).toBe(true);
        expect(screen.getByText(V2_TRANSACTION_ID)).toBeInTheDocument();
        expect(screen.queryByText(byLabelText('Signature'))).not.toBeInTheDocument();
        expect(screen.queryByText(V2_INDEX_KEY)).not.toBeInTheDocument();
    });

    it.each([
        ['the base58 index key', V2_INDEX_KEY],
        ['the hex transaction ID', V2_TRANSACTION_ID],
    ])('should omit the Signature row for %s while the raw transaction is still loading', async (_, signature) => {
        renderSummaryCard({
            parsed: MOCK_PARSED_V2_TX,
            raw: { ...mockRawTransactionDetails(), status: FetchStatus.Fetching },
            signature,
        });

        expect(await screen.findByText(byLabelText('Confirmation'))).toBeInTheDocument();
        expect(screen.queryByText(byLabelText('Signature'))).not.toBeInTheDocument();
    });

    it('should keep the Signature row with its tooltip and omit the transaction ID for a legacy transaction', async () => {
        renderSummaryCard();

        expect(await screen.findByText(byLabelText('Signature'))).toBeInTheDocument();
        expect(screen.getByText(DEFAULT_SIGNATURE)).toBeInTheDocument();
        expect(hasTooltip('Signature')).toBe(true);
        expect(screen.queryByText(byLabelText('Transaction ID'))).not.toBeInTheDocument();
    });
});
