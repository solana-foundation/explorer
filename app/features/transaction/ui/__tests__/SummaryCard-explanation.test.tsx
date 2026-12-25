import { MockTransactionsProvider } from '@storybook-config/__mocks__/MockTransactionsProvider';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AutoRefresh } from '@/app/shared/lib/use-auto-refresh';

import { DEFAULT_SIGNATURE, MOCK_PARSED_TX, MOCK_RAW_TX, MOCK_STATUS } from '../__fixtures__/transaction';
import { withTransactionProviders } from '../__fixtures__/withTransactionProviders';
import { SummaryCard } from '../SummaryCard';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

describe('SummaryCard explanation', () => {
    beforeEach(() => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', 'true');
        vi.stubEnv('NEXT_PUBLIC_BOTID_ENABLED', 'true');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it('should open the explanation between the card actions and the rows', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'rejected' })));
        renderSummary();
        const button = screen.getByRole('button', { name: 'Explain' });

        await userEvent.click(button);

        const text = await screen.findByText('The Explorer could not explain this transaction.');
        expect(button.compareDocumentPosition(text)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(text.compareDocumentPosition(screen.getByText('Status'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('should show no Explain button while the feature is off', () => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', 'false');
        renderSummary();

        expect(screen.getByText('Status')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Explain' })).toBeNull();
    });
});

function renderSummary() {
    return render(
        <MockTransactionsProvider
            parsed={{ [DEFAULT_SIGNATURE]: MOCK_PARSED_TX }}
            raw={{ [DEFAULT_SIGNATURE]: MOCK_RAW_TX }}
            status={{ [DEFAULT_SIGNATURE]: MOCK_STATUS }}
        >
            <SummaryCard signature={DEFAULT_SIGNATURE} autoRefresh={AutoRefresh.Inactive} />
        </MockTransactionsProvider>,
        { wrapper: withTransactionProviders({}, {}) },
    );
}
