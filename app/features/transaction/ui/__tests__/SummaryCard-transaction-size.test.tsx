import { screen } from '@testing-library/react';

import { useFeatureActivationSlot } from '@/app/entities/feature-gate/model/use-feature-activation-slot';

import { useTransactionSizeLimit } from '../../model/use-transaction-size-limit';
import { renderSummaryCard } from '../__fixtures__/render-summary-card';
import { MOCK_PARSED_V1_TX, MOCK_RAW_V1_TX } from '../__fixtures__/transaction';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));
vi.mock('../../model/use-transaction-size-limit', async importOriginal => {
    const { useTransactionSizeLimit } = await importOriginal<typeof import('../../model/use-transaction-size-limit')>();
    return { useTransactionSizeLimit: vi.fn(useTransactionSizeLimit) };
});
vi.mock('@/app/entities/feature-gate/model/use-feature-activation-slot', () => ({
    useFeatureActivationSlot: vi.fn(),
}));

describe('SummaryCard transaction size limit', () => {
    afterEach(() => {
        vi.mocked(useTransactionSizeLimit).mockReset();
    });

    it('should cap a single-signer legacy transaction at the packet size', async () => {
        renderSummaryCard();

        expect(await screen.findByText('Max is 1,232 bytes')).toBeInTheDocument();
    });

    it('should cap a v1 transaction at 4,096 bytes while the SIMD-0742 gate is not active', async () => {
        vi.mocked(useFeatureActivationSlot).mockReturnValue(null);

        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        expect(await screen.findByText('Max is 4,096 bytes')).toBeInTheDocument();
    });

    it('should show the limit that applies at the transaction slot', async () => {
        vi.mocked(useTransactionSizeLimit).mockReturnValue(8192);

        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        expect(await screen.findByText('Max is 8,192 bytes')).toBeInTheDocument();
        expect(useTransactionSizeLimit).toHaveBeenLastCalledWith(
            MOCK_RAW_V1_TX.data?.raw?.parsedTransaction,
            312_456_789n,
        );
    });

    it('should hide the limit while the SIMD-0742 gate is unread', async () => {
        vi.mocked(useTransactionSizeLimit).mockReturnValue(undefined);

        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        const serializedSize = MOCK_RAW_V1_TX.data?.raw?.serializedSize.toLocaleString('en-US');
        expect(await screen.findByText(`${serializedSize} bytes`)).toBeInTheDocument();
        expect(screen.queryByText('Max is', { exact: false })).not.toBeInTheDocument();
    });
});
