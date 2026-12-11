import { screen } from '@testing-library/react';

import { byLabelText } from '../__fixtures__/by-label-text';
import { renderSummaryCard } from '../__fixtures__/render-summary-card';
import {
    MOCK_PARSED_V1_NO_LIMIT_TX,
    MOCK_PARSED_V1_TX,
    MOCK_RAW_V1_NO_LIMIT_TX,
    MOCK_RAW_V1_TX,
} from '../__fixtures__/transaction';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

async function rowValue(label: string): Promise<string | null | undefined> {
    const [labelCell] = await screen.findAllByText((_content, element) => element?.textContent === label);
    return labelCell?.nextElementSibling?.textContent;
}

describe('SummaryCard v1 undeclared resource limits', () => {
    it('should render the loaded accounts data size limit default when the message declares none', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_NO_LIMIT_TX, raw: MOCK_RAW_V1_NO_LIMIT_TX });

        expect(await rowValue('Loaded accounts data size limit')).toBe('0');
    });

    it('should render the heap size default when the message declares none', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_NO_LIMIT_TX, raw: MOCK_RAW_V1_NO_LIMIT_TX });

        expect(await rowValue('Heap size')).toBe('32,768');
    });

    it('should render a zero priority fee when the v1 message declares no fee', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_NO_LIMIT_TX, raw: MOCK_RAW_V1_NO_LIMIT_TX });

        expect(await rowValue('Priority fee (total)')).toBe('◎0');
    });
});

describe('SummaryCard v1 declared resource limits', () => {
    it('should render the declared compute unit limit in the CUs Consumed / Limit row', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        expect(await rowValue('CUs Consumed / Limit')).toBe('150 / 8,442');
    });

    it('should render the declared loaded accounts data size limit', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        expect(await rowValue('Loaded accounts data size limit')).toBe('75,013');
    });

    it('should render the declared heap size', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        expect(await rowValue('Heap size')).toBe('262,144');
    });

    it('should render the declared priority fee', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        expect(await rowValue('Priority fee (total)')).toBe('◎0.00001');
    });
});

describe('SummaryCard resource limits of a legacy transaction', () => {
    it.each(['Priority fee (total)', 'Loaded accounts data size limit', 'Heap size'])(
        'should omit the %s row',
        async label => {
            renderSummaryCard();

            expect(await screen.findByText('Max is 1,232 bytes')).toBeInTheDocument();
            expect(screen.queryByText(byLabelText(label))).not.toBeInTheDocument();
        },
    );
});
