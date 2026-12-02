import { type TokenAmount } from '@entities/token-amount';
import { type TransactionWithMeta } from '@entities/transaction-data';
import { TOKEN_PROGRAM_ID } from '@providers/accounts/tokens';
import { FetchStatus } from '@providers/cache';
import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { describe, expect, it, vi } from 'vitest';

import { TokenTransfersCard } from '../TokenTransfersCard';

const MINT = 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W';
const SOURCE = 'GsbwXfJraMomNxBcpR3DBr9yoWR2PmN93PEaYJz7MSTN';
const DESTINATION = '9noXzpXnkyEcKF3AeXqUHTdR59V5uvrRBUZ9bwfQwxNq';
const SIGNATURE = 'signature';

const mocks = vi.hoisted(() => ({ history: undefined as unknown }));

vi.mock('@providers/accounts', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/accounts')>()),
    useAccountHistory: () => mocks.history,
}));
vi.mock('@features/transaction-history/model/use-fetch-account-history', () => ({
    useEnableTransactionFetches: vi.fn(),
    useFetchAccountHistory: () => vi.fn(),
    useFetchUnfetchedTransactions: () => vi.fn(),
    useRetryFailedTransactions: () => vi.fn(),
}));
vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: Cluster.Mainnet, url: 'http://rpc' }) }));
vi.mock('@providers/accounts/tokens', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/accounts/tokens')>()),
    useScaledUiAmountMultiplier: () => ({ multiplier: '1.007474126658766', status: 'known' }),
}));
vi.mock('@entities/token-info', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/token-info')>()),
    fetchTokenInfoFromApi: () => Promise.resolve(undefined),
}));
vi.mock('@components/common/Address', () => ({ Address: () => <span>address</span> }));
vi.mock('@components/common/Signature', () => ({ Signature: () => <span>signature</span> }));
vi.mock('@components/account/token-extensions/ScaledUiAmountMultiplierTooltip', () => ({
    default: ({ rawAmount }: { rawAmount: TokenAmount }) => (
        <span data-raw-amount={String(rawAmount.amount)} data-testid="scaled-tooltip" />
    ),
}));
vi.mock('@/app/components/shared/ui/refresh-button', () => ({ RefreshButton: () => null }));

describe('TokenTransfersCard amounts', () => {
    it('should scale the amount of a transfer with the decimals of a token balance', async () => {
        mocks.history = toHistory({
            parsed: { info: { amount: '123450000000', destination: DESTINATION, source: SOURCE }, type: 'transfer' },
        });

        render(<TokenTransfersCard address={MINT} />);

        await screen.findAllByText('1,243.72680936');
    });

    it('should scale the raw amount of a transferChecked, not the UI amount', async () => {
        mocks.history = toHistory({
            parsed: {
                info: {
                    destination: DESTINATION,
                    mint: MINT,
                    source: SOURCE,
                    tokenAmount: { amount: '250000000', decimals: 8, uiAmountString: '2.5' },
                },
                type: 'transferChecked',
            },
        });

        render(<TokenTransfersCard address={MINT} />);

        await screen.findAllByText('2.51868531');
    });

    it('should show the unscaled amount in the multiplier tooltip', async () => {
        mocks.history = toHistory({
            parsed: { info: { amount: '123450000000', destination: DESTINATION, source: SOURCE }, type: 'transfer' },
        });

        render(<TokenTransfersCard address={MINT} />);

        const tooltips = await screen.findAllByTestId('scaled-tooltip');
        expect(tooltips[0]).toHaveAttribute('data-raw-amount', '123450000000');
    });

    // The mint filter keeps a transfer only when a token balance names its account, so the decimals are
    // unknown only when that balance has none.
    it('should show the raw amount of a transfer when the decimals are unknown', async () => {
        mocks.history = toHistory(
            { parsed: { info: { amount: '1500000', destination: DESTINATION, source: SOURCE }, type: 'transfer' } },
            { amount: '0' },
        );

        render(<TokenTransfersCard address={MINT} />);

        await screen.findAllByText('1,500,000');
        expect(screen.getAllByText('raw')).not.toHaveLength(0);
    });
});

function toHistory(instruction: { parsed: unknown }, tokenAmount: object = { amount: 0n, decimals: 8 }) {
    const transactionWithMeta = {
        meta: {
            postTokenBalances: [{ accountIndex: 0, mint: MINT, tokenAmount }],
        },
        transaction: {
            message: {
                accountKeys: [{ pubkey: new PublicKey(SOURCE) }],
                instructions: [{ ...instruction, program: 'spl-token', programId: TOKEN_PROGRAM_ID }],
            },
        },
    } as unknown as TransactionWithMeta;

    return {
        data: {
            fetched: [{ blockTime: null, err: null, signature: SIGNATURE, slot: 1 }],
            foundOldest: true,
            transactionMap: new Map([[SIGNATURE, transactionWithMeta]]),
        },
        status: FetchStatus.Fetched,
    };
}
