import { gen } from '@__fixtures__/gen';
import { Cluster } from '@utils/cluster';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { lastDispatch, rpcStub } from '@/app/__tests__/mock-rpc';

import { fetchBlock, FetchStatus } from '../block';

const MOCK_URL = 'https://api.mainnet-beta.solana.com';
const SLOT = 100;
const PARENT_SLOT = 99;

const getBlocks = vi.fn();
const getSlotLeaders = vi.fn();
const getRpc = vi.fn((_url: string) => rpcStub({ getBlocks, getSlotLeaders }));

vi.mock('@/app/entities/cluster/api/get-rpc', () => ({
    getRpc: (...args: [string]) => getRpc(...args),
}));

const fetchBlockBySlot = vi.fn();
vi.mock('@entities/block-data', () => ({
    fetchBlock: (...args: unknown[]) => fetchBlockBySlot(...args),
}));

const LEADERS = [gen.address(1), gen.address(2), gen.address(3)];

const dispatch = vi.fn<Parameters<typeof fetchBlock>[0]>();

beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    fetchBlockBySlot.mockResolvedValue({ parentSlot: BigInt(PARENT_SLOT) });
});

describe('fetchBlock', () => {
    it('should keep the child slot and leaders in their kit types', async () => {
        getBlocks.mockResolvedValue([101n, 102n]);
        getSlotLeaders.mockResolvedValue(LEADERS);

        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);

        expect(getRpc).toHaveBeenCalledWith(MOCK_URL);
        expect(getBlocks).toHaveBeenCalledWith(101n, 200n);
        // parentSlot..childSlot inclusive
        expect(getSlotLeaders).toHaveBeenCalledWith(99n, 3);

        const { data, status } = lastDispatch(dispatch);
        expect(status).toBe(FetchStatus.Fetched);
        expect(data?.childSlot).toBe(101n);
        expect(data?.parentLeader).toBe(LEADERS[0]);
        expect(data?.blockLeader).toBe(LEADERS[1]);
        expect(data?.childLeader).toBe(LEADERS[2]);
    });

    it('should leave the child slot and child leader undefined when no later block exists', async () => {
        getBlocks.mockResolvedValue([]);
        getSlotLeaders.mockResolvedValue(LEADERS);

        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);

        expect(getSlotLeaders).toHaveBeenCalledWith(99n, 2);
        const { data } = lastDispatch(dispatch);
        expect(data?.childSlot).toBeUndefined();
        expect(data?.childLeader).toBeUndefined();
        expect(data?.blockLeader).toBe(LEADERS[1]);
    });

    it('should still report the block when the leader lookup fails', async () => {
        getBlocks.mockResolvedValue([101n]);
        getSlotLeaders.mockRejectedValue(new Error('leader schedule unavailable'));

        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);

        const { data, status } = lastDispatch(dispatch);
        expect(status).toBe(FetchStatus.Fetched);
        expect(data?.blockLeader).toBeUndefined();
    });

    it('should report an empty block when the slot was skipped', async () => {
        fetchBlockBySlot.mockResolvedValue(null);

        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);

        expect(getBlocks).not.toHaveBeenCalled();
        expect(lastDispatch(dispatch)).toMatchObject({ data: {}, status: FetchStatus.Fetched });
    });

    it('should dispatch FetchFailed when the block fetch throws', async () => {
        fetchBlockBySlot.mockRejectedValue(new Error('rpc boom'));

        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);

        expect(lastDispatch(dispatch)).toMatchObject({ data: undefined, status: FetchStatus.FetchFailed });
    });
});

afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
});

describe('block page revisits', () => {
    it('should serve a fresh provider without repeating the three RPC calls or extending the expiry', async () => {
        getBlocks.mockResolvedValue([101n]);
        getSlotLeaders.mockResolvedValue(LEADERS);
        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);
        vi.advanceTimersByTime(4_000);

        const back = vi.fn<Parameters<typeof fetchBlock>[0]>();
        await fetchBlock(back, MOCK_URL, Cluster.Mainnet, SLOT);
        expect(lastDispatch(back)).toMatchObject({
            data: { block: { parentSlot: 99n }, blockLeader: LEADERS[1], childSlot: 101n },
            status: FetchStatus.Fetched,
        });
        expect(fetchBlockBySlot).toHaveBeenCalledTimes(1);
        expect(getBlocks).toHaveBeenCalledTimes(1);
        expect(getSlotLeaders).toHaveBeenCalledTimes(1);

        vi.advanceTimersByTime(1_000);
        await fetchBlock(back, MOCK_URL, Cluster.Mainnet, SLOT);
        expect(fetchBlockBySlot).toHaveBeenCalledTimes(2);
    });

    it('should keep only one slot and isolates endpoints and clusters', async () => {
        getBlocks.mockResolvedValue([102n]);
        getSlotLeaders.mockResolvedValue([...LEADERS, gen.address(4)]);
        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);
        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT + 1);
        await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);
        await fetchBlock(dispatch, MOCK_URL, Cluster.Devnet, SLOT);
        await fetchBlock(dispatch, 'https://other.invalid', Cluster.Devnet, SLOT);
        expect(fetchBlockBySlot).toHaveBeenCalledTimes(5);
    });

    it('should not retain custom RPC data', async () => {
        getBlocks.mockResolvedValue([101n]);
        getSlotLeaders.mockResolvedValue(LEADERS);
        await fetchBlock(dispatch, MOCK_URL, Cluster.Custom, SLOT);
        await fetchBlock(dispatch, MOCK_URL, Cluster.Custom, SLOT);
        expect(fetchBlockBySlot).toHaveBeenCalledTimes(2);
    });

    it('should retry skipped slots, failed reads and incomplete results', async () => {
        fetchBlockBySlot.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('unavailable'));
        getBlocks.mockResolvedValueOnce([]).mockResolvedValue([101n]);
        getSlotLeaders
            .mockResolvedValueOnce(LEADERS)
            .mockRejectedValueOnce(new Error('retry'))
            .mockResolvedValue(LEADERS);
        for (let attempt = 0; attempt < 5; attempt++) {
            await fetchBlock(dispatch, MOCK_URL, Cluster.Mainnet, SLOT);
        }
        expect(fetchBlockBySlot).toHaveBeenCalledTimes(5);
        expect(lastDispatch(dispatch).data?.childLeader).toBe(LEADERS[2]);
    });
});
