import type { TokenAmount } from '@entities/token-amount';
import type { TokenTransferSourceData } from '@features/transaction-history';
import { FetchStatus } from '@providers/cache';
import { address } from '@solana/kit';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import { TOKEN_2022_PROGRAM_ADDRESS } from '@solana-program/token-2022';
import { render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { describe, expect, it, vi } from 'vitest';

import { TokenTransfersCard } from '../TokenTransfersCard';

const MINT = 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W';
const OTHER_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SOURCE = 'GsbwXfJraMomNxBcpR3DBr9yoWR2PmN93PEaYJz7MSTN';
const DESTINATION = '9noXzpXnkyEcKF3AeXqUHTdR59V5uvrRBUZ9bwfQwxNq';
const SIGNATURE = 'signature';
const TRANSFER = { info: { amount: '123450000000', destination: DESTINATION, source: SOURCE }, type: 'transfer' };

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

    it('should list a transfer of an inner instruction', async () => {
        mocks.history = historyOf({
            innerInstructions: [
                { index: 0, instructions: [{ parsed: TRANSFER, programAddress: TOKEN_PROGRAM_ADDRESS }] },
            ],
            instructions: [{ programAddress: SYSTEM_PROGRAM_ADDRESS }],
        });

        render(<TokenTransfersCard address={MINT} />);

        const tooltips = await screen.findAllByTestId('scaled-tooltip');
        expect(tooltips[0]).toHaveAttribute('data-raw-amount', '123450000000');
    });

    it('should list a transferChecked of the Token-2022 program', async () => {
        mocks.history = historyOf({
            instructions: [
                {
                    parsed: {
                        info: {
                            destination: DESTINATION,
                            mint: MINT,
                            source: SOURCE,
                            tokenAmount: { amount: '250000000', decimals: 8, uiAmountString: '2.5' },
                        },
                        type: 'transferChecked',
                    },
                    programAddress: TOKEN_2022_PROGRAM_ADDRESS,
                },
            ],
        });

        render(<TokenTransfersCard address={MINT} />);

        const tooltips = await screen.findAllByTestId('scaled-tooltip');
        expect(tooltips[0]).toHaveAttribute('data-raw-amount', '250000000');
    });

    it('should leave out a transfer of another mint', async () => {
        mocks.history = toHistory({
            parsed: { info: { amount: '123450000000', destination: DESTINATION, source: SOURCE }, type: 'transfer' },
        });

        render(<TokenTransfersCard address={OTHER_MINT} />);

        await screen.findAllByText('No transfers found');
    });
});

function toHistory(instruction: { parsed: unknown }) {
    return historyOf({ instructions: [{ ...instruction, programAddress: TOKEN_PROGRAM_ADDRESS }] });
}

function historyOf(overrides: Partial<TokenTransferSourceData>) {
    const source: TokenTransferSourceData = {
        accountAddresses: [address(SOURCE)],
        innerInstructions: [],
        instructions: [],
        postTokenBalances: [
            { accountIndex: 0, mint: MINT, owner: undefined, tokenAmount: { amount: 0n, decimals: 8 } },
        ],
        preTokenBalances: [],
        ...overrides,
    };

    return {
        data: {
            fetched: [{ blockTime: null, err: null, signature: SIGNATURE, slot: 1 }],
            foundOldest: true,
            tokenTransfersMap: new Map([[SIGNATURE, source]]),
        },
        status: FetchStatus.Fetched,
    };
}
