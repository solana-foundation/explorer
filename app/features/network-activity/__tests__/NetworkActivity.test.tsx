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

const VALID_SIGNATURE = '5'.repeat(88);

describe('NetworkActivity', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.cluster.connectableUrl = 'https://api.devnet.solana.com';
        mocks.buildClusterPath.mockImplementation((pathname: string) => `${pathname}?cluster=devnet`);
        mocks.getSlot.mockReturnValue({ send: vi.fn().mockResolvedValue(100n) });
        mocks.getBlock.mockImplementation((slot: bigint) => ({
            send: vi.fn().mockResolvedValue(slot === 100n ? { signatures: [VALID_SIGNATURE] } : null),
        }));
        mocks.getRpc.mockReturnValue({ getBlock: mocks.getBlock, getSlot: mocks.getSlot });
    });

    it('should render available blocks and transactions while omitting skipped slots', async () => {
        render(<NetworkActivity />);

        const blockLink = await screen.findByRole('link', { name: 'Block 100, 1 transaction' });
        expect(blockLink).toHaveAttribute('href', '/block/100?cluster=devnet');
        expect(screen.getByText('1 transaction')).toBeInTheDocument();

        const transactionLink = screen.getByRole('link', {
            name: `Transaction ${VALID_SIGNATURE}, slot 100`,
        });
        expect(transactionLink).toHaveAttribute('href', `/tx/${VALID_SIGNATURE}?cluster=devnet`);
        expect(screen.queryByRole('link', { name: 'Block 99, 1 transaction' })).not.toBeInTheDocument();
        expect(mocks.getBlock).toHaveBeenCalledTimes(5);
        expect(mocks.buildClusterPath).toHaveBeenCalledWith('/block/100');
        expect(mocks.buildClusterPath).toHaveBeenCalledWith(`/tx/${VALID_SIGNATURE}`);
    });

    it('should fetch only one new block after initialization', async () => {
        render(<NetworkActivity />);
        await screen.findByRole('link', { name: 'Block 100, 1 transaction' });
        mocks.getSlot.mockReturnValue({ send: vi.fn().mockResolvedValue(101n) });
        mocks.getBlock.mockReturnValue({ send: vi.fn().mockResolvedValue({ signatures: ['6'.repeat(88)] }) });
        fireEvent(document, new Event('visibilitychange'));
        expect(await screen.findByRole('link', { name: 'Block 101, 1 transaction' })).toBeInTheDocument();
        expect(mocks.getBlock).toHaveBeenCalledTimes(6);
        expect(screen.getByRole('link', { name: 'Block 100, 1 transaction' })).toBeInTheDocument();
    });

    it('should keep the previous activity visible when a later poll fails', async () => {
        render(<NetworkActivity />);
        await screen.findByRole('link', { name: 'Block 100, 1 transaction' });

        mocks.getSlot.mockReturnValue({ send: vi.fn().mockRejectedValue(new Error('offline')) });
        fireEvent(document, new Event('visibilitychange'));
        expect(await screen.findAllByRole('status')).toHaveLength(2);

        expect(await screen.findByRole('link', { name: 'Block 100, 1 transaction' })).toBeInTheDocument();
        expect(screen.queryByText('Activity is unavailable')).not.toBeInTheDocument();
    });
});
