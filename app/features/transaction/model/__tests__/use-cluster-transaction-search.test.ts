// @vitest-environment jsdom

import { getRpc } from '@shared/lib/rpc';
import { act, renderHook } from '@testing-library/react';
import { useSearchParams } from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SIGNATURE } from '@/app/__fixtures__/gen';
import { rpcStub } from '@/app/__tests__/mock-rpc';
import { waitForHook } from '@/app/__tests__/swr-hook';
import { V2_INDEX_KEY, V2_TRANSACTION_ID } from '@/app/entities/transaction-data/__fixtures__/wire-transactions';
import { Cluster } from '@/app/utils/cluster';

const mockSend = vi.fn();

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

vi.mock('@/app/shared/lib/rpc/get-rpc', () => ({ getRpc: vi.fn() }));
vi.mocked(getRpc).mockImplementation(() => rpcStub({ getSignatureStatuses: mockSend }) as never);

const NOT_FOUND = { value: [null] };
const FOUND = { value: [{ confirmationStatus: 'finalized', confirmations: null, err: null, slot: 100 }] };

describe('useClusterTransactionSearch', () => {
    beforeEach(() => {
        vi.useFakeTimers({ advanceTimeDelta: 1, shouldAdvanceTime: true });
        vi.clearAllMocks();
        mockSend.mockResolvedValue(NOT_FOUND);
        vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as ReturnType<typeof useSearchParams>);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('should start in the searching state', async () => {
        // Keep probes pending so the hook stays in "searching"
        mockSend.mockReturnValue(new Promise(() => {}));
        const { useClusterTransactionSearch } = await import('../use-cluster-transaction-search');

        const { result } = renderHook(() => useClusterTransactionSearch(DEFAULT_SIGNATURE, Cluster.Mainnet));

        await waitForHook(() => expect(result.current.status).toBe('searching'));
        expect(result.current.searchingCluster).toBe(Cluster.Devnet);
    });

    it('should report the cluster where the signature is found', async () => {
        mockSend.mockResolvedValueOnce(FOUND);
        const { useClusterTransactionSearch } = await import('../use-cluster-transaction-search');

        const { result } = renderHook(() => useClusterTransactionSearch(DEFAULT_SIGNATURE, Cluster.Devnet));

        await waitForHook(() => expect(result.current.status).toBe('found'));
        // Devnet is the current cluster and excluded, so Mainnet is probed first
        expect(result.current.foundCluster).toBe(Cluster.Mainnet);
    });

    it('should report not-found after probing every public cluster', async () => {
        const { useClusterTransactionSearch } = await import('../use-cluster-transaction-search');

        const { result } = renderHook(() => useClusterTransactionSearch(DEFAULT_SIGNATURE, Cluster.Mainnet));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000);
        });

        await waitForHook(() => expect(result.current.status).toBe('not-found'));
        expect(result.current.foundCluster).toBeUndefined();
        expect(result.current.searchingCluster).toBeUndefined();
    });

    it('should exclude the current cluster from the probe list', async () => {
        const { useClusterTransactionSearch } = await import('../use-cluster-transaction-search');

        renderHook(() => useClusterTransactionSearch(DEFAULT_SIGNATURE, Cluster.Mainnet));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000);
        });

        // Mainnet is current, so only Devnet + Testnet are probed
        expect(getRpc).toHaveBeenCalledTimes(2);
    });

    it('should never probe an endpoint from the query string', async () => {
        // Sending the signature the visitor is viewing to a link-supplied node would disclose what they are
        // looking at to whoever wrote the link, ahead of any consent. See the same case in
        // `use-cluster-resource-search.test.ts`.
        vi.mocked(useSearchParams).mockReturnValue(
            new URLSearchParams('cluster=custom&customUrl=https://attacker.example/rpc') as ReturnType<
                typeof useSearchParams
            >,
        );
        const { useClusterTransactionSearch } = await import('../use-cluster-transaction-search');

        renderHook(() => useClusterTransactionSearch(DEFAULT_SIGNATURE, Cluster.Custom));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000);
        });

        const urls = vi.mocked(getRpc).mock.calls.map(([target]) => (typeof target === 'string' ? target : target.url));
        expect(urls).not.toContain('https://attacker.example/rpc');
        expect(getRpc).toHaveBeenCalledTimes(3);
    });

    it('should probe other clusters with the index key of a v2 transaction ID', async () => {
        mockSend.mockResolvedValueOnce(FOUND);
        const { useClusterTransactionSearch } = await import('../use-cluster-transaction-search');

        const { result } = renderHook(() => useClusterTransactionSearch(V2_TRANSACTION_ID, Cluster.Mainnet));

        await waitForHook(() => expect(result.current.status).toBe('found'));
        expect(mockSend).toHaveBeenCalledWith([V2_INDEX_KEY], { searchTransactionHistory: true });
    });

    it('should continue probing when a cluster errors', async () => {
        mockSend.mockRejectedValueOnce(new Error('RPC unreachable')).mockResolvedValueOnce(FOUND);
        const { useClusterTransactionSearch } = await import('../use-cluster-transaction-search');

        const { result } = renderHook(() => useClusterTransactionSearch(DEFAULT_SIGNATURE, Cluster.Mainnet));

        await waitForHook(() => expect(result.current.status).toBe('found'));
        // First probe (Devnet) rejects, second probe (Testnet) resolves as found
        expect(result.current.foundCluster).toBe(Cluster.Testnet);
    });
});
