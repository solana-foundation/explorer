import { screen } from '@testing-library/react';

import { renderSummaryCard } from '../__fixtures__/render-summary-card';
import { MOCK_PARSED_V1_TX, MOCK_RAW_V1_TX } from '../__fixtures__/transaction';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

describe('SummaryCard transaction size limit', () => {
    it('should cap a single-signer legacy transaction at the packet size', async () => {
        renderSummaryCard();

        expect(await screen.findByText('Max is 1,232 bytes')).toBeInTheDocument();
    });

    it('should cap a v1 transaction at the v1 size limit', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        expect(await screen.findByText('Max is 4,096 bytes')).toBeInTheDocument();
    });
});
