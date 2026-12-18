import { programMetadataIdls, SYSTEM_ROOT } from '@entities/instruction-intent/mocks/fixtures';
import { FetchStatus } from '@providers/cache';
import { MockTransactionsProvider } from '@storybook-config/__mocks__/MockTransactionsProvider';
import { fireEvent, render, screen } from '@testing-library/react';

import { AutoRefresh } from '@/app/shared/lib/use-auto-refresh';

import { DEFAULT_SIGNATURE, MOCK_PARSED_TX, MOCK_RAW_TX, MOCK_STATUS } from '../__fixtures__/transaction';
import { withTransactionProviders } from '../__fixtures__/withTransactionProviders';
import { SummaryCard } from '../SummaryCard';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

vi.mock('@entities/idl/@x/instruction-intent', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/idl/@x/instruction-intent')>()),
    useProgramIdls: () => programMetadataIdls(SYSTEM_ROOT),
}));

const MOCK_PARSED_TX_WITH_INNER = withInnerInstructions(MOCK_PARSED_TX);

describe('SummaryCard intents', () => {
    it('should show the intent list with the top-level instruction count', async () => {
        renderSummary({ raw: MOCK_RAW_TX });

        expect(await screen.findByTestId('instruction-intent-list')).toBeInTheDocument();
        expect(screen.getByTestId('instruction-intent-list-count')).toHaveTextContent('1 instruction');
    });

    it('should show loading rows while the raw transaction loads', () => {
        renderSummary({ raw: { status: FetchStatus.Fetching } });
        openList();

        expect(screen.getByTestId('instruction-intent-list-item-loading')).toBeInTheDocument();
    });

    it('should name the program and say the intent is unavailable when the raw fetch fails', () => {
        renderSummary({ raw: { status: FetchStatus.FetchFailed } });
        openList();

        expect(screen.getByTestId('instruction-intent-list-item-unavailable')).toHaveTextContent(
            'System Program · intent unavailable',
        );
        expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    });

    it('should list only the top-level instructions when the transaction has inner instructions', () => {
        renderSummary({ parsed: MOCK_PARSED_TX_WITH_INNER, raw: MOCK_RAW_TX });

        expect(screen.getByTestId('instruction-intent-list-count')).toHaveTextContent('1 instruction');
        openList();
        expect(screen.getAllByTestId('instruction-intent-list-item')).toHaveLength(1);
    });

    it('should not show the list before the parsed transaction loads', () => {
        renderSummary({ hasParsed: false, raw: MOCK_RAW_TX });

        expect(screen.queryByTestId('instruction-intent-list')).not.toBeInTheDocument();
    });
});

function renderSummary({
    hasParsed = true,
    parsed = MOCK_PARSED_TX,
    ...props
}: {
    raw: typeof MOCK_RAW_TX | { status: FetchStatus };
    hasParsed?: boolean;
    parsed?: typeof MOCK_PARSED_TX;
}) {
    return render(
        <MockTransactionsProvider
            parsed={hasParsed ? { [DEFAULT_SIGNATURE]: parsed } : {}}
            raw={{ [DEFAULT_SIGNATURE]: props.raw as typeof MOCK_RAW_TX }}
            status={{ [DEFAULT_SIGNATURE]: MOCK_STATUS }}
        >
            <SummaryCard signature={DEFAULT_SIGNATURE} autoRefresh={AutoRefresh.Inactive} />
        </MockTransactionsProvider>,
        { wrapper: withTransactionProviders({}, {}) },
    );
}

function openList() {
    fireEvent.click(screen.getByTestId('instruction-intent-list-toggle'));
}

function withInnerInstructions(details: typeof MOCK_PARSED_TX): typeof MOCK_PARSED_TX {
    const transactionWithMeta = details.data?.transactionWithMeta;
    const [instruction] = transactionWithMeta?.transaction.message.instructions ?? [];
    if (!transactionWithMeta?.meta || !instruction) throw new Error('expected a transaction with an instruction');
    return {
        ...details,
        data: {
            ...details.data,
            transactionWithMeta: {
                ...transactionWithMeta,
                meta: { ...transactionWithMeta.meta, innerInstructions: [{ index: 0, instructions: [instruction] }] },
            },
        },
    };
}
