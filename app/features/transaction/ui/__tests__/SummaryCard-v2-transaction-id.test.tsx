import { V2_INDEX_KEY, V2_TRANSACTION_ID } from '@entities/transaction-data/__fixtures__/wire-transactions';
import { screen } from '@testing-library/react';

import { byLabelText } from '../__fixtures__/by-label-text';
import { renderSummaryCard } from '../__fixtures__/render-summary-card';
import { DEFAULT_SIGNATURE, MOCK_PARSED_V2_TX, MOCK_RAW_V2_TX } from '../__fixtures__/transaction';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

async function rowValue(label: string): Promise<string | null | undefined> {
    const [labelCell] = await screen.findAllByText(byLabelText(label));
    return labelCell?.nextElementSibling?.textContent;
}

describe('SummaryCard v2 transaction ID', () => {
    it('should render the transaction ID and the index key of a v2 transaction', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V2_TX, raw: MOCK_RAW_V2_TX, signature: V2_INDEX_KEY });

        expect(await rowValue('Transaction ID')).toBe(V2_TRANSACTION_ID);
        expect(await rowValue('Index key')).toBe(V2_INDEX_KEY);
        expect(screen.queryByText(byLabelText('Signature'))).not.toBeInTheDocument();
    });

    it('should render the base58 index key when the path holds the hex transaction ID', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V2_TX, raw: MOCK_RAW_V2_TX, signature: V2_TRANSACTION_ID });

        expect(await rowValue('Index key')).toBe(V2_INDEX_KEY);
    });

    it('should keep the Signature row and omit the transaction ID for a legacy transaction', async () => {
        renderSummaryCard();

        expect(await rowValue('Signature')).toBe(DEFAULT_SIGNATURE);
        expect(screen.queryByText(byLabelText('Transaction ID'))).not.toBeInTheDocument();
        expect(screen.queryByText(byLabelText('Index key'))).not.toBeInTheDocument();
    });
});
