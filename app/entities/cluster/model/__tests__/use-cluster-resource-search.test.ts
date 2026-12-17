// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { useSearchParams } from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { waitForHook } from '@/app/__tests__/swr-hook';
import { Cluster } from '@/app/utils/cluster';

import { useClusterResourceSearch } from '../use-cluster-resource-search';

const RESOURCE_ID = 'test-resource-id';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

describe('useClusterResourceSearch', () => {
    beforeEach(() => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        vi.clearAllMocks();
        vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as ReturnType<typeof useSearchParams>);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('should start in the searching state on the first non-current cluster', async () => {
        // Keep the probe pending so the hook stays in "searching"
        const probe = vi.fn(() => new Promise<boolean>(() => {}));

        const { result } = renderHook(() =>
            useClusterResourceSearch({ currentCluster: Cluster.Mainnet, probe, resourceId: RESOURCE_ID }),
        );

        await waitForHook(() => expect(result.current.status).toBe('searching'));
        expect(result.current.searchingCluster).toBe(Cluster.Devnet);
    });

    it('should report the cluster where the resource is found', async () => {
        const probe = vi.fn().mockResolvedValueOnce(true);

        const { result } = renderHook(() =>
            useClusterResourceSearch({ currentCluster: Cluster.Devnet, probe, resourceId: RESOURCE_ID }),
        );

        await waitForHook(() => expect(result.current.status).toBe('found'));
        // Devnet is the current cluster and excluded, so Mainnet is probed first
        expect(result.current.foundCluster).toBe(Cluster.Mainnet);
    });

    it('should report not-found after probing every public cluster except the current one', async () => {
        const probe = vi.fn().mockResolvedValue(false);

        const { result } = renderHook(() =>
            useClusterResourceSearch({ currentCluster: Cluster.Mainnet, probe, resourceId: RESOURCE_ID }),
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000);
        });

        await waitForHook(() => expect(result.current.status).toBe('not-found'));
        expect(result.current.foundCluster).toBeUndefined();
        expect(result.current.searchingCluster).toBeUndefined();
        // Mainnet is current, so only Devnet + Testnet are probed
        expect(probe).toHaveBeenCalledTimes(2);
    });

    it('should never probe an endpoint from the query string', async () => {
        // The resource id is whatever the visitor is looking at, and the probe sends it. Probing a
        // link-supplied endpoint would hand that address or signature to whoever wrote the link — and on a
        // pending custom cluster the param is still in the bar, since the prompt needs its subject. Trust
        // is decided once, in `decideCustomUrl`; this hook does not get a second, weaker vote.
        vi.mocked(useSearchParams).mockReturnValue(
            new URLSearchParams('cluster=custom&customUrl=https://attacker.example/rpc') as ReturnType<
                typeof useSearchParams
            >,
        );
        const probe = vi.fn().mockResolvedValue(false);

        renderHook(() => useClusterResourceSearch({ currentCluster: Cluster.Custom, probe, resourceId: RESOURCE_ID }));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000);
        });

        expect(probe.mock.calls.map(([url]) => url)).not.toContain('https://attacker.example/rpc');
        // The public clusters are still searched, so the card keeps working.
        expect(probe).toHaveBeenCalledTimes(3);
    });

    it('should continue probing when a cluster probe throws', async () => {
        const probe = vi.fn().mockRejectedValueOnce(new Error('RPC unreachable')).mockResolvedValueOnce(true);

        const { result } = renderHook(() =>
            useClusterResourceSearch({ currentCluster: Cluster.Mainnet, probe, resourceId: RESOURCE_ID }),
        );

        await waitForHook(() => expect(result.current.status).toBe('found'));
        // First probe (Devnet) rejects, second probe (Testnet) resolves as found
        expect(result.current.foundCluster).toBe(Cluster.Testnet);
    });

    it('should pace after a failed probe instead of flickering through the clusters', async () => {
        // Deterministic timers: a failing probe must not skip the pacing delay, or the searching
        // indicator blitzes through every cluster in a fraction of a second.
        vi.useFakeTimers();
        // Devnet rejects immediately; Testnet stays pending so the indicator can be observed between them.
        const probe = vi
            .fn()
            .mockRejectedValueOnce(new Error('RPC unreachable'))
            .mockImplementationOnce(() => new Promise<boolean>(() => {}));

        const { result } = renderHook(() =>
            useClusterResourceSearch({ currentCluster: Cluster.Mainnet, probe, resourceId: RESOURCE_ID }),
        );

        // Flush the rejected probe without advancing the pacing timer.
        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });
        expect(result.current.searchingCluster).toBe(Cluster.Devnet);
        expect(probe).toHaveBeenCalledTimes(1);

        // Still on Devnet before the delay elapses — the next cluster is not probed early.
        await act(async () => {
            await vi.advanceTimersByTimeAsync(600);
        });
        expect(result.current.searchingCluster).toBe(Cluster.Devnet);
        expect(probe).toHaveBeenCalledTimes(1);

        // Only once the pacing delay passes does it move on to the next cluster.
        await act(async () => {
            await vi.advanceTimersByTimeAsync(200);
        });
        expect(result.current.searchingCluster).toBe(Cluster.Testnet);
        expect(probe).toHaveBeenCalledTimes(2);
    });

    it('should report not-found when every cluster probe throws', async () => {
        const probe = vi.fn().mockRejectedValue(new Error('RPC unreachable'));

        const { result } = renderHook(() =>
            useClusterResourceSearch({ currentCluster: Cluster.Mainnet, probe, resourceId: RESOURCE_ID }),
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000);
        });

        await waitForHook(() => expect(result.current.status).toBe('not-found'));
        expect(result.current.foundCluster).toBeUndefined();
        expect(result.current.searchingCluster).toBeUndefined();
        // Every non-current public cluster was attempted before falling through to not-found
        expect(probe).toHaveBeenCalledTimes(2);
    });
});
