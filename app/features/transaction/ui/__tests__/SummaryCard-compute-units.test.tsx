import { FetchStatus } from '@providers/cache';
import { render, screen } from '@testing-library/react';

import { AutoRefresh } from '@/app/shared/lib/use-auto-refresh';

import {
    DEFAULT_SIGNATURE,
    MOCK_PARSED_TX,
    MOCK_PARSED_V1_NO_LIMIT_TX,
    MOCK_RAW_TIGHT_BUDGET_TX,
    MOCK_RAW_V1_NO_LIMIT_TX,
    MOCK_STATUS,
} from '../__fixtures__/transaction';
import { withTransactionProviders } from '../__fixtures__/withTransactionProviders';
import { SummaryCard } from '../SummaryCard';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

describe('SummaryCard compute unit limit', () => {
    it('should show the limit that a SetComputeUnitLimit instruction requests', async () => {
        renderSummary(MOCK_RAW_TIGHT_BUDGET_TX);

        expect(await screen.findByText('150 / 1,000')).toBeInTheDocument();
    });

    it('should show a zero limit for a v1 transaction that declares no limit', async () => {
        renderSummary(MOCK_RAW_V1_NO_LIMIT_TX, MOCK_PARSED_V1_NO_LIMIT_TX);

        expect(await screen.findByText('0 / 0')).toBeInTheDocument();
    });

    it('should show only the consumed units when the raw transaction fails to load', async () => {
        renderSummary({ status: FetchStatus.FetchFailed });

        expect(await screen.findByText('CUs Consumed')).toBeInTheDocument();
        expect(screen.queryByText('CUs Consumed / Limit')).not.toBeInTheDocument();
    });
});

function renderSummary(
    raw: NonNullable<Parameters<typeof withTransactionProviders>[2]>[string],
    parsed = MOCK_PARSED_TX,
) {
    const Wrapper = withTransactionProviders(
        { [DEFAULT_SIGNATURE]: parsed },
        { [DEFAULT_SIGNATURE]: MOCK_STATUS },
        { [DEFAULT_SIGNATURE]: raw },
    );

    return render(
        <Wrapper>
            <SummaryCard signature={DEFAULT_SIGNATURE} autoRefresh={AutoRefresh.Inactive} />
        </Wrapper>,
    );
}
