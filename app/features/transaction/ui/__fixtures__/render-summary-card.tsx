import { render } from '@testing-library/react';

import { AutoRefresh } from '@/app/shared/lib/use-auto-refresh';

import { SummaryCard } from '../SummaryCard';
import { DEFAULT_SIGNATURE, MOCK_PARSED_TX, MOCK_RAW_TX, MOCK_STATUS } from './transaction';
import { withTransactionProviders } from './withTransactionProviders';

export function renderSummaryCard({
    parsed = MOCK_PARSED_TX,
    raw = MOCK_RAW_TX,
}: { parsed?: typeof MOCK_PARSED_TX; raw?: typeof MOCK_RAW_TX } = {}) {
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
