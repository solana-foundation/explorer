import { render, screen } from '@testing-library/react';

import { AutoRefresh } from '@/app/shared/lib/use-auto-refresh';

import {
    DEFAULT_SIGNATURE,
    MEMO_TEXT,
    MOCK_PARSED_MEMO_TX,
    MOCK_RAW_TX,
    MOCK_STATUS,
} from '../__fixtures__/transaction';
import { withTransactionProviders } from '../__fixtures__/withTransactionProviders';
import { SummaryCard } from '../SummaryCard';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

describe('SummaryCard memo', () => {
    it('should show the memo under the Summary rows', async () => {
        const Wrapper = withTransactionProviders(
            { [DEFAULT_SIGNATURE]: MOCK_PARSED_MEMO_TX },
            { [DEFAULT_SIGNATURE]: MOCK_STATUS },
            { [DEFAULT_SIGNATURE]: MOCK_RAW_TX },
        );
        render(
            <Wrapper>
                <SummaryCard signature={DEFAULT_SIGNATURE} autoRefresh={AutoRefresh.Inactive} />
            </Wrapper>,
        );

        const memo = await screen.findByText(MEMO_TEXT);
        const lastSummaryRow = screen.getByText('Transaction Version');
        expect(lastSummaryRow.compareDocumentPosition(memo)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(screen.getByText('Memo')).toBeInTheDocument();
    });
});
