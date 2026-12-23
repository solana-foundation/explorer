import { address } from '@solana/kit';
import { renderHook } from '@testing-library/react';
import { Cluster, ClusterStatus } from '@utils/cluster';
import type { SWRConfiguration } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { reported } from '@/app/__tests__/rpc-errors';
import {
    type ClusterContext,
    clusterContext,
    connectedTo,
    FAST_RETRY,
    settleRetries,
    swrWrapper,
    waitForHook,
} from '@/app/__tests__/swr-hook';
import { Logger } from '@/app/shared/lib/logger';
import { ROUTE_TIMEOUT_MS, UPSTREAM_TIMEOUT_MS } from '@/app/shared/lib/timeouts';

import { ERROR_RETRY_COUNT, useFeatureActivationSlot } from '../use-feature-activation-slot';

const MAINNET_URL = 'https://api.mainnet-beta.solana.com';
const TESTNET_URL = 'https://api.testnet.solana.com';
const LOCAL_URL = 'http://localhost:8899';
const CUSTOM_URL = 'https://my-node.test';
const FEATURE = address('8KTXNkRZFexjDHadwxurDbhuchNWptwkzPxVTgVDCMy9');

const mocks = vi.hoisted(() => ({
    cluster: {} as ClusterContext,
    fetchFeatureActivationSlot: vi.fn(),
    getRpc: vi.fn(),
    rpc: {},
}));

// `shouldUseDirectRpc` stays real: which endpoint gets asked is the decision under test.
vi.mock('@entities/cluster/@x/feature-gate', async () => {
    const { shouldUseDirectRpc } = await vi.importActual<
        typeof import('@/app/entities/cluster/lib/should-use-direct-rpc')
    >('@/app/entities/cluster/lib/should-use-direct-rpc');
    return { getRpc: mocks.getRpc, shouldUseDirectRpc, useCluster: () => mocks.cluster };
});

// Only the RPC read is stubbed; the payload parse the route path depends on stays real.
vi.mock('../../api/fetch-feature-activation-slot', async () => {
    const actual = await vi.importActual<typeof import('../../api/fetch-feature-activation-slot')>(
        '../../api/fetch-feature-activation-slot',
    );
    return { ...actual, fetchFeatureActivationSlot: mocks.fetchFeatureActivationSlot };
});

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('useFeatureActivationSlot', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.cluster = connectedTo(Cluster.Mainnet, MAINNET_URL);
        fetchMock.mockResolvedValue(routeResponse('7'));
        mocks.getRpc.mockReturnValue(mocks.rpc);
        mocks.fetchFeatureActivationSlot.mockResolvedValue(0n);
    });

    it('should report nothing before the request resolves', () => {
        fetchMock.mockReturnValue(new Promise(() => {}));

        expect(renderActivationSlot().result.current).toBeUndefined();
    });

    it('should report the slot the route read', async () => {
        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(7n));
    });

    it('should report null when the route says the cluster has not activated the feature', async () => {
        fetchMock.mockResolvedValue(routeResponse(null));

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBeNull());
    });

    it('should ask the route for the active cluster and feature', async () => {
        renderActivationSlot();

        await waitForHook(() =>
            expect(fetchMock).toHaveBeenCalledWith(
                `/api/feature-activation-slot?cluster=${Cluster.Mainnet}&feature=${FEATURE}`,
                expect.objectContaining({ signal: expect.any(AbortSignal) }),
            ),
        );
    });

    // The value, not just the presence: this deadline has to outlast the route's own, or a cold start
    // turns a classified answer into an abort.
    it('should wait on the route for longer than the route waits on the node', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');

        renderActivationSlot();

        await waitForHook(() => expect(timeout).toHaveBeenCalledWith(ROUTE_TIMEOUT_MS));
    });

    it.each([
        ['a custom cluster, which the route refuses to resolve', Cluster.Custom, CUSTOM_URL],
        ['a known cluster pointed at a local validator, which the server cannot reach', Cluster.Devnet, LOCAL_URL],
    ])('should read the endpoint directly on %s', async (_reason, cluster, url) => {
        mocks.cluster = connectedTo(cluster, url);
        mocks.fetchFeatureActivationSlot.mockResolvedValue(123n);

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(123n));
        expect(mocks.getRpc).toHaveBeenCalledWith(url);
        expect(mocks.fetchFeatureActivationSlot).toHaveBeenCalledWith(mocks.rpc, FEATURE, {
            abortSignal: expect.any(AbortSignal),
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    // A connection that is accepted and never answered would otherwise leave the size limit absent with
    // nothing waiting on it.
    it('should bound the wait at the visitor’s own node too', async () => {
        mocks.cluster = connectedTo(Cluster.Custom, CUSTOM_URL);
        const timeout = vi.spyOn(AbortSignal, 'timeout');

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(0n));
        expect(timeout).toHaveBeenCalledWith(UPSTREAM_TIMEOUT_MS);
    });

    // Covers a URL held for consent and one not yet judged alike: both leave `url` on the fallback, so
    // only `connectableUrl` can gate the request.
    it('should ask nothing until the endpoint is one the visitor agreed to', async () => {
        mocks.cluster = { ...connectedTo(Cluster.Custom, LOCAL_URL), connectableUrl: undefined };

        const { result } = renderActivationSlot();

        await settleRetries();
        expect(result.current).toBeUndefined();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(mocks.fetchFeatureActivationSlot).not.toHaveBeenCalled();
    });

    // A caller that will not use the slot would otherwise reach the visitor's own node for nothing.
    it('should ask nothing when the caller has deferred the read', async () => {
        mocks.cluster = connectedTo(Cluster.Custom, CUSTOM_URL);

        const { result } = renderHook(() => useFeatureActivationSlot(FEATURE, { enabled: false }), {
            wrapper: swrWrapper(FAST_RETRY),
        });

        await settleRetries();
        expect(result.current).toBeUndefined();
        expect(mocks.fetchFeatureActivationSlot).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should drop the previous cluster answer when the cluster changes', async () => {
        const { rerender, result } = renderActivationSlot();
        await waitForHook(() => expect(result.current).toBe(7n));

        fetchMock.mockReturnValue(new Promise(() => {}));
        mocks.cluster = connectedTo(Cluster.Testnet, TESTNET_URL);
        rerender();

        expect(result.current).toBeUndefined();
        await waitForHook(() =>
            expect(fetchMock).toHaveBeenCalledWith(
                `/api/feature-activation-slot?cluster=${Cluster.Testnet}&feature=${FEATURE}`,
                expect.anything(),
            ),
        );
    });

    // A known cluster repointed at a local validator keeps the same cluster, so only the endpoint in the
    // key can tell the two requests apart.
    it('should read again when only the endpoint changes', async () => {
        const { rerender, result } = renderActivationSlot();
        await waitForHook(() => expect(result.current).toBe(7n));

        mocks.cluster = connectedTo(Cluster.Mainnet, LOCAL_URL);
        rerender();

        await waitForHook(() => expect(mocks.getRpc).toHaveBeenCalledWith(LOCAL_URL));
    });

    // The route stays quiet about a refusal, because any caller can provoke one. This client sends a
    // single fixed request, so a refusal reaching it means our own bug or a deploy that left it behind.
    // It will refuse the next attempt identically.
    it('should report a refusal the route deliberately did not, once and without retrying it', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 400 } as Response);

        renderActivationSlot({ dedupingInterval: 0 });
        await settleRetries();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(Logger.warn).toHaveBeenCalledTimes(1);
        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            reported({ cluster: Cluster.Mainnet, feature: FEATURE, status: 400 }, 'always'),
        );
        // The bot gate ahead of the route refuses visitors it misjudges, and this fires once per visitor
        // with no CDN in front of it: one gate misfiring must not set the error rate on its own.
        expect(Logger.error).not.toHaveBeenCalled();
    });

    // The route counted this one answered, so nothing on its side could have said otherwise. Covers a body
    // that parses but states no slot and one that is not JSON at all: only the second rejects on the way
    // in, and both must land the same way. Asking again cannot change a body's shape.
    it.each([
        ['a body that states no slot', () => Promise.resolve({ slot: 42 })],
        ['a body that is not JSON at all', () => Promise.reject(new SyntaxError('Unexpected token <'))],
    ])('should report nothing for %s, and report it once without retrying', async (_reason, json) => {
        fetchMock.mockResolvedValue({ json, ok: true } as Response);

        const { result } = renderActivationSlot({ dedupingInterval: 0 });
        await settleRetries();

        expect(result.current).toBeUndefined();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(Logger.warn).toHaveBeenCalledTimes(1);
        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            reported({ cluster: Cluster.Mainnet, feature: FEATURE, parseError: expect.any(String) }, 'always'),
        );
        expect(Logger.error).not.toHaveBeenCalled();
    });

    // The route recorded these itself; repeating them per visitor turns one outage into a flood.
    it.each([
        ['a node the route could not reach', 502],
        ['a cluster the route has no endpoint for', 500],
    ])('should not report or retry %s, which the route settled and already logged', async (_reason, status) => {
        fetchMock.mockResolvedValue({ ok: false, status } as Response);

        renderActivationSlot({ dedupingInterval: 0 });
        await settleRetries();

        // Called once: a 502 or 500 waits on configuration, so asking again cannot change it.
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(Logger.warn).not.toHaveBeenCalled();
        expect(Logger.error).not.toHaveBeenCalled();
    });

    // Pins the two retryable 5xx apart from the settled ones above, and the deadline apart from a plain 500.
    it('should retry the route deadline until it answers', async () => {
        fetchMock.mockResolvedValueOnce({ ok: false, status: 504 } as Response);

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(7n));
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    // A rejected fetch is no route answer at all — most likely the connection — so it is worth another go.
    it('should retry a rejected fetch until it answers', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('network error'));

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(7n));
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    // Not the route's own answer: a rate limit comes from whatever stands in front of it and clears on
    // its own. It is nobody's bug, and one throttled region would otherwise report once per visitor.
    it('should retry a rate limit without reporting it', async () => {
        fetchMock.mockResolvedValueOnce({ ok: false, status: 429 } as Response);

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(7n));
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(Logger.warn).not.toHaveBeenCalled();
        expect(Logger.error).not.toHaveBeenCalled();
    });

    // A tab may sit open for hours; uncapped, the route is asked forever.
    it('should stop retrying a failure that keeps repeating, and report nothing', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 503 } as Response);

        const { result } = renderActivationSlot({ dedupingInterval: 0 });
        await settleRetries();

        expect(fetchMock).toHaveBeenCalledTimes(ERROR_RETRY_COUNT + 1);
        expect(result.current).toBeUndefined();
    });

    it("should not retry at the visitor's own node", async () => {
        mocks.cluster = connectedTo(Cluster.Custom, CUSTOM_URL);
        mocks.fetchFeatureActivationSlot.mockRejectedValue(new Error('rpc down'));

        const { result } = renderActivationSlot({ dedupingInterval: 0 });
        await settleRetries();

        expect(result.current).toBeUndefined();
        expect(mocks.fetchFeatureActivationSlot).toHaveBeenCalledTimes(1);
    });

    // The route reaches the node through the server, so the client's own connection health does not gate
    // the read: a cluster still settling must not blank the size limit.
    it.each([
        ['connecting', ClusterStatus.Connecting],
        ['failed', ClusterStatus.Failure],
    ])('should still read through the route while the cluster connection is %s', async (_case, status) => {
        mocks.cluster = clusterContext({
            cluster: Cluster.Mainnet,
            connectableUrl: MAINNET_URL,
            status,
            url: MAINNET_URL,
        });

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(7n));
    });
});

function renderActivationSlot(overrides: SWRConfiguration = {}) {
    return renderHook(() => useFeatureActivationSlot(FEATURE, { enabled: true }), {
        wrapper: swrWrapper({ ...FAST_RETRY, ...overrides }),
    });
}

function routeResponse(slot: string | null): Response {
    return { json: () => Promise.resolve({ slot }), ok: true } as Response;
}
