import { V2_INDEX_KEY, V2_TRANSACTION_ID } from '@entities/transaction-data/__fixtures__/wire-transactions';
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
    it('should render the transaction ID and the signature (index key) of a v2 transaction, with no Index key row', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V2_TX, raw: MOCK_RAW_V2_TX, signature: V2_INDEX_KEY });

        expect(await screen.findByText(byLabelText('Transaction ID'))).toBeInTheDocument();
        expect(screen.getByText(byLabelText('Signature'))).toBeInTheDocument();
        expect(screen.getByText(V2_TRANSACTION_ID)).toBeInTheDocument();
        expect(screen.getByText(V2_INDEX_KEY)).toBeInTheDocument();
        expect(screen.queryByText(byLabelText('Index key'))).not.toBeInTheDocument();
    });

    it('should explain both v2 rows with a tooltip', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V2_TX, raw: MOCK_RAW_V2_TX, signature: V2_INDEX_KEY });

        await screen.findByText(byLabelText('Transaction ID'));
        expect(hasTooltip('Transaction ID')).toBe(true);
        expect(hasTooltip('Signature')).toBe(true);
    });

    it('should render the base58 index key when the path holds the hex transaction ID', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V2_TX, raw: MOCK_RAW_V2_TX, signature: V2_TRANSACTION_ID });

        expect(await screen.findByText(V2_INDEX_KEY)).toBeInTheDocument();
    });

    it('should keep the Signature row with its tooltip and omit the transaction ID for a legacy transaction', async () => {
        renderSummaryCard();

        expect(await screen.findByText(byLabelText('Signature'))).toBeInTheDocument();
        expect(screen.getByText(DEFAULT_SIGNATURE)).toBeInTheDocument();
        // Legacy keeps a "Signature" row; its tooltip explains the value is the first Ed25519 signature.
        expect(hasTooltip('Signature')).toBe(true);
        expect(screen.queryByText(byLabelText('Transaction ID'))).not.toBeInTheDocument();
        expect(screen.queryByText(byLabelText('Index key'))).not.toBeInTheDocument();
    });
});
