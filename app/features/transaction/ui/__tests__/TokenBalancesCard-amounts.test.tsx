import type { TokenAmount } from '@entities/token-amount';
import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';

import { TokenBalancesCardInner } from '../TokenBalancesCard';

const MINT = 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W';

const mocks = vi.hoisted<{ multiplier: string | undefined }>(() => ({ multiplier: undefined }));

vi.mock('@/app/providers/cluster', () => ({ useCluster: () => ({ cluster: Cluster.Custom, genesisHash: undefined }) }));
vi.mock('@/app/providers/accounts/tokens', async importOriginal => ({
    ...(await importOriginal<typeof import('@/app/providers/accounts/tokens')>()),
    useScaledUiAmountMultiplier: () => ({ multiplier: mocks.multiplier, status: 'known' }),
}));
vi.mock('@components/common/Address', () => ({ Address: () => <span>address</span> }));
vi.mock('@components/account/token-extensions/ScaledUiAmountMultiplierTooltip', () => ({
    default: ({ rawAmount }: { rawAmount: TokenAmount }) => (
        <span data-raw-amount={String(rawAmount.amount)} data-testid="scaled-tooltip" />
    ),
}));

describe('TokenBalancesCard amounts', () => {
    it('should show the change as the difference of the scaled balances', () => {
        mocks.multiplier = '1.007474126658766';

        const { container } = renderRow({ decimals: 8, postAmount: 200000000000n, preAmount: 500000000000n });

        expect(container.textContent).toContain('-3,022.42237998');
        expect(container.textContent).toContain('2,014.94825331 tokens');
    });

    it('should not show a small balance or change in exponential notation', () => {
        mocks.multiplier = undefined;

        const { container } = renderRow({ decimals: 8, postAmount: 5n, preAmount: 0n });

        expect(container.textContent).toContain('+0.00000005');
        expect(container.textContent).toContain('0.00000005 tokens');
    });

    it('should show the unscaled balance in the multiplier tooltip', () => {
        mocks.multiplier = '1.007474126658766';

        renderRow({ decimals: 8, postAmount: 3372093639n, preAmount: 3378096731n });

        expect(screen.getByTestId('scaled-tooltip')).toHaveAttribute('data-raw-amount', '3372093639');
    });
});

function renderRow(amounts: { decimals: number; postAmount: bigint; preAmount: bigint }) {
    return render(
        <TokenBalancesCardInner rows={[{ account: new PublicKey(MINT), accountIndex: 0, mint: MINT, ...amounts }]} />,
    );
}
