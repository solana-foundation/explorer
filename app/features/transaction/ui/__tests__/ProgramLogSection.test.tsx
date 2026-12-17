import { render, screen } from '@testing-library/react';

import {
    DEFAULT_SIGNATURE,
    MOCK_EMPTY_LOGS_FAILED_TX,
    MOCK_EMPTY_LOGS_TX,
    MOCK_NO_LOGS_TX,
    MOCK_PARSED_TX,
    MOCK_STATUS,
} from '../__fixtures__/transaction';
import { withTransactionProviders } from '../__fixtures__/withTransactionProviders';
import { ProgramLogSection } from '../ProgramLogSection';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

function renderLogs(parsed: typeof MOCK_PARSED_TX) {
    const Wrapper = withTransactionProviders({ [DEFAULT_SIGNATURE]: parsed }, { [DEFAULT_SIGNATURE]: MOCK_STATUS });
    return render(
        <Wrapper>
            <ProgramLogSection signature={DEFAULT_SIGNATURE} />
        </Wrapper>,
    );
}

describe('ProgramLogSection', () => {
    it('should render the logs with the Parsed and RAW controls when the transaction has logs', async () => {
        renderLogs(MOCK_PARSED_TX);

        expect(await screen.findByRole('heading', { name: 'Logs' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Parsed' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'RAW' })).toBeInTheDocument();
    });

    it('should show the runtime error when an instruction failed before it logged anything', async () => {
        renderLogs(MOCK_EMPTY_LOGS_FAILED_TX);

        expect(await screen.findByRole('heading', { name: 'Logs' })).toBeInTheDocument();
        expect(screen.getByText('invalid account data for instruction', { exact: false })).toBeInTheDocument();
    });

    it.each([
        ['absent', MOCK_NO_LOGS_TX],
        ['empty', MOCK_EMPTY_LOGS_TX],
    ])('should hide the section when the transaction has %s logs', (_case, parsed) => {
        renderLogs(parsed);

        expect(screen.queryByRole('heading', { name: 'Logs' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Parsed' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'RAW' })).not.toBeInTheDocument();
    });
});
