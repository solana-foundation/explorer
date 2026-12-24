import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    buildClusterPath: vi.fn((pathname: string) => `${pathname}?cluster=devnet`),
    cluster: { connectableUrl: 'https://api.devnet.solana.com' },
    getBlock: vi.fn(),
    getRpc: vi.fn(),
    getSlot: vi.fn(),
}));

vi.mock('@entities/cluster', () => ({
    getRpc: mocks.getRpc,
    useBuildClusterPath: () => mocks.buildClusterPath,
    useCluster: () => mocks.cluster,
}));

import { NetworkActivity } from '../NetworkActivity';

const LEADER = 'L'.repeat(44);
const VALID_SIGNATURE = '5'.repeat(88);

describe('NetworkActivity', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.cluster.connectableUrl = 'https://api.devnet.solana.com';
        mocks.buildClusterPath.mockImplementation((pathname: string) => `${pathname}?cluster=devnet`);
        mocks.getSlot.mockReturnValue({ send: vi.fn().mockResolvedValue(100n) });
        mocks.getBlock.mockImplementation((slot: bigint) => ({
            send: vi.fn().mockResolvedValue(
                slot === 100n
                    ? {
                          rewards: [{ pubkey: LEADER, rewardType: 'Fee' }],
                          signatures: [VALID_SIGNATURE],
                      }
                    : null,
            ),
        }));
        mocks.getRpc.mockReturnValue({
            getBlock: mocks.getBlock,
            getSlot: mocks.getSlot,
        });
    });

    it('should render finalized block and transaction tables with cluster-aware links', async () => {
        render(<NetworkActivity />);

        expect(await screen.findByRole('columnheader', { name: 'Leader' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/block/100?cluster=devnet');
        expect(screen.getByRole('link', { name: 'Latest block' })).toHaveAttribute('href', '/block/100?cluster=devnet');
        expect(screen.getByRole('link', { name: 'LLLLLLL…LLLLLL' })).toHaveAttribute(
            'href',
            `/address/${LEADER}?cluster=devnet`,
        );
        expect(screen.getByRole('link', { name: '5555555…555555' })).toHaveAttribute(
            'href',
            `/tx/${VALID_SIGNATURE}?cluster=devnet`,
        );
        expect(screen.getByText('Finalized')).toHaveClass('positive');
        expect(mocks.getSlot).toHaveBeenCalledWith({ commitment: 'finalized' });
        expect(mocks.getBlock).toHaveBeenCalledWith(
            100n,
            expect.objectContaining({ commitment: 'finalized', rewards: true }),
        );
        expect(mocks.getBlock).toHaveBeenCalledTimes(5);
    });

    it('should fetch one new block after initialization', async () => {
        render(<NetworkActivity />);
        await screen.findByRole('link', { name: 'Latest block' });

        mocks.getSlot.mockReturnValue({ send: vi.fn().mockResolvedValue(101n) });
        mocks.getBlock.mockReturnValue({
            send: vi.fn().mockResolvedValue({
                rewards: [{ pubkey: LEADER, rewardType: 'Fee' }],
                signatures: ['6'.repeat(88)],
            }),
        });
        fireEvent(document, new Event('visibilitychange'));

        expect(await screen.findByRole('link', { name: '6666666…666666' })).toBeInTheDocument();
        expect(mocks.getBlock).toHaveBeenCalledTimes(6);
        expect(screen.getAllByRole('link', { name: '100' })).toHaveLength(2);
    });

    it('should keep previous results visible when a later poll fails', async () => {
        render(<NetworkActivity />);
        await screen.findByRole('link', { name: 'Latest block' });

        mocks.getSlot.mockReturnValue({
            send: vi.fn().mockRejectedValue(new Error('offline')),
        });
        fireEvent(document, new Event('visibilitychange'));

        expect(await screen.findByRole('status')).toHaveTextContent('Showing previous results. Retrying shortly.');
        expect(screen.getByRole('link', { name: 'Latest block' })).toBeInTheDocument();
    });

    it.each([null, undefined])('should keep a block row when its rewards are %s', async rewards => {
        mocks.getBlock.mockReturnValue({
            send: vi.fn().mockResolvedValue({ rewards, signatures: [VALID_SIGNATURE] }),
        });
        render(<NetworkActivity />);

        expect(await screen.findByRole('link', { name: 'Latest block' })).toHaveAttribute(
            'href',
            '/block/100?cluster=devnet',
        );
        expect(screen.getAllByText('—')).toHaveLength(5);
    });

    it('should report an idle cluster once its blocks load without transactions', async () => {
        mocks.getBlock.mockReturnValue({
            send: vi.fn().mockResolvedValue({ rewards: [], signatures: [] }),
        });
        render(<NetworkActivity />);

        expect(screen.getByRole('status')).toHaveTextContent('Loading network activity…');
        expect(await screen.findByText('No transactions in recent blocks.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: '100' })).toBeInTheDocument();
    });
});
