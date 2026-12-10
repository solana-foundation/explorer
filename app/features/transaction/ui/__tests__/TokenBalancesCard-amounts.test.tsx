import type { TokenAmount, TransactionTokenBalance } from '@entities/token-amount';
import { type ParsedMessageAccount, PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';

import { generateTokenBalanceRows, TokenBalancesCardInner } from '../TokenBalancesCard';

const MINT = 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W';
const OTHER_MINT = 'So11111111111111111111111111111111111111112';
const ACCOUNTS: ParsedMessageAccount[] = [{ pubkey: new PublicKey(OTHER_MINT), signer: false, writable: true }];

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

describe('generateTokenBalanceRows', () => {
    it('should pair the pre and post raw amounts of one account', () => {
        const rows = generateTokenBalanceRows([tokenBalance(MINT, 100n)], [tokenBalance(MINT, 150n)], ACCOUNTS);

        expect(rows).toMatchObject([{ decimals: 2, mint: MINT, postAmount: 150n, preAmount: 100n }]);
    });

    it('should zero the post amount of an account that has no post balance', () => {
        const rows = generateTokenBalanceRows([tokenBalance(MINT, 100n)], [], ACCOUNTS);

        expect(rows).toMatchObject([{ decimals: 2, mint: MINT, postAmount: 0n, preAmount: 100n }]);
    });

    it('should zero the pre amount of an account that has no pre balance', () => {
        const rows = generateTokenBalanceRows([], [tokenBalance(MINT, 150n)], ACCOUNTS);

        expect(rows).toMatchObject([{ decimals: 2, mint: MINT, postAmount: 150n, preAmount: 0n }]);
    });

    it('should return one row for each mint when the mint of an account changes', () => {
        const rows = generateTokenBalanceRows([tokenBalance(MINT, 100n)], [tokenBalance(OTHER_MINT, 7n, 9)], ACCOUNTS);

        expect(rows).toMatchObject([
            { decimals: 2, mint: MINT, postAmount: 0n, preAmount: 100n },
            { decimals: 9, mint: OTHER_MINT, postAmount: 7n, preAmount: 0n },
        ]);
    });
});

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

function tokenBalance(mint: string, amount: bigint, decimals = 2): TransactionTokenBalance {
    return { accountIndex: 0, mint, owner: undefined, tokenAmount: { amount, decimals } };
}

function renderRow(amounts: { decimals: number; postAmount: bigint; preAmount: bigint }) {
    return render(
        <TokenBalancesCardInner rows={[{ account: new PublicKey(MINT), accountIndex: 0, mint: MINT, ...amounts }]} />,
    );
}
