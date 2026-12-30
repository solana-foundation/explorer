import { RpcMethodUnavailableError } from '@shared/lib/rpc';
import { act, renderHook } from '@testing-library/react';
import { Cluster, ClusterStatus } from '@utils/cluster';
import type { SWRConfiguration } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reported } from '@/app/__tests__/rpc-errors';
import {
    type ClusterContext,
    clusterContext,
    connectedTo,
    FAST_RETRY,
    refocusTab,
    renderHookWithRevalidate,
    settleRetries,
    swrWrapper,
    UNTHROTTLED_FOCUS,
    waitForHook,
} from '@/app/__tests__/swr-hook';
import { Logger } from '@/app/shared/lib/logger';
import { ROUTE_TIMEOUT_MS, UPSTREAM_TIMEOUT_MS } from '@/app/shared/lib/timeouts';

import { ERROR_RETRY_COUNT, useSupply } from '../use-supply';

const MAINNET_URL = 'https://api.mainnet-beta.solana.com';
const DEVNET_URL = 'https://api.devnet.solana.com';
const LOCAL_URL = 'http://localhost:8899';

const mocks = vi.hoisted(() => ({
    cluster: {} as ClusterContext,
    getRpc: vi.fn(),
    getSupply: vi.fn(),
}));

// `shouldUseDirectRpc` stays real: which endpoint gets asked is the decision under test.
vi.mock('@entities/cluster', async () => {
    const { shouldUseDirectRpc } = await vi.importActual<
        typeof import('@/app/entities/cluster/lib/should-use-direct-rpc')
    >('@/app/entities/cluster/lib/should-use-direct-rpc');
    return { getRpc: mocks.getRpc, shouldUseDirectRpc, useCluster: () => mocks.cluster };
});
// No local logger mock: the global setup already covers every method, a narrower one would not.

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('useSupply', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.cluster = clusterContext({
            cluster: Cluster.Mainnet,
            connectableUrl: MAINNET_URL,
            // Connecting on purpose: supply must not wait on the health check.
            status: ClusterStatus.Connecting,
            url: MAINNET_URL,
        });
        fetchMock.mockResolvedValue(supplyResponse());
        mocks.getRpc.mockReturnValue({ getSupply: mocks.getSupply });
        mocks.getSupply.mockReturnValue({ send: () => Promise.resolve({ value: rpcSupply() }) });
    });

    // The deadline tests below spy on a global; left in place it would outlive this file.
    afterEach(() => vi.restoreAllMocks());

    it('should report loading before the request resolves', () => {
        fetchMock.mockReturnValue(new Promise(() => {}));

        expect(renderSupply().result.current).toEqual({ kind: 'loading' });
    });

    it('should ask the route while the cluster health check is still connecting', async () => {
        renderSupply();

        await waitForHook(() =>
            expect(fetchMock).toHaveBeenCalledWith(
                `/api/supply?cluster=${Cluster.Mainnet}`,
                expect.objectContaining({ signal: expect.any(AbortSignal) }),
            ),
        );
    });

    // The check failing is where the route earns its keep: the node is unreachable for a genesis hash and
    // the cache can still answer. Gating on status at all would turn that into a dead card.
    it('should ask the route when the cluster health check has failed', async () => {
        mocks.cluster = clusterContext({
            cluster: Cluster.Mainnet,
            connectableUrl: MAINNET_URL,
            status: ClusterStatus.Failure,
            url: MAINNET_URL,
        });

        const { result } = renderSupply();

        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        expect(fetchMock).toHaveBeenCalledWith(`/api/supply?cluster=${Cluster.Mainnet}`, expect.anything());
    });

    // The value, not just the presence: this deadline has to outlast the route's own, or a cold start
    // turns an answer the route classified into an abort that reads as retryable and is recorded nowhere.
    it('should wait on the route for longer than the route waits on the node', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');

        renderSupply();

        await waitForHook(() => expect(timeout).toHaveBeenCalledWith(ROUTE_TIMEOUT_MS));
    });

    // A connection that is accepted and never answered would otherwise leave the card spinning for good:
    // no error, no retry button, and nothing recorded anywhere.
    it('should bound the wait at the visitor’s own node too', async () => {
        mocks.cluster = customCluster();
        const send = vi.fn(() => Promise.resolve({ value: rpcSupply() }));
        mocks.getSupply.mockReturnValue({ send });
        const timeout = vi.spyOn(AbortSignal, 'timeout');

        const { result } = renderSupply();

        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        expect(send).toHaveBeenCalledWith({ abortSignal: expect.any(AbortSignal) });
        expect(timeout).toHaveBeenCalledWith(UPSTREAM_TIMEOUT_MS);
    });

    it('should report the supply once the route answers', async () => {
        const { result } = renderSupply();

        await waitForHook(() =>
            expect(result.current).toEqual({
                kind: 'ready',
                supply: { circulating: 1n, total: 3n },
            }),
        );
    });

    it('should ask the endpoint directly on a custom cluster, which the route refuses to resolve', async () => {
        mocks.cluster = clusterContext({
            cluster: Cluster.Custom,
            connectableUrl: 'https://my-node.test',
            status: ClusterStatus.Connected,
            url: 'https://my-node.test',
        });

        const { result } = renderSupply();

        // The whole figure, not just the state: this path skips `parseSupplyPayload`, so nothing else
        // would notice the two counts being read out of the wrong fields.
        await waitForHook(() =>
            expect(result.current).toEqual({ kind: 'ready', supply: { circulating: 1n, total: 3n } }),
        );
        expect(mocks.getRpc).toHaveBeenCalledWith({ provider: 'default', url: 'https://my-node.test' });
        expect(fetchMock).not.toHaveBeenCalled();
        // Dropping the flag here would put the whole account list on the wire, in the browser.
        expect(mocks.getSupply).toHaveBeenCalledWith({
            commitment: 'finalized',
            excludeNonCirculatingAccountsList: true,
        });
    });

    it('should ask directly on a known cluster pointed at a local validator, which the server cannot reach', async () => {
        mocks.cluster = clusterContext({
            cluster: Cluster.Devnet,
            connectableUrl: 'http://localhost:8899',
            status: ClusterStatus.Connected,
            url: 'http://localhost:8899',
        });

        const { result } = renderSupply();

        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        expect(mocks.getRpc).toHaveBeenCalledWith({ provider: 'default', url: 'http://localhost:8899' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    // Covers a URL held for consent and one not yet judged alike: both leave `url` on the fallback, so
    // only `connectableUrl` can gate the request.
    it('should ask nothing until the endpoint is one the visitor agreed to', async () => {
        mocks.cluster = clusterContext({
            cluster: Cluster.Custom,
            connectableUrl: undefined,
            status: ClusterStatus.Connecting,
            url: 'http://localhost:8899',
        });

        const { result } = renderSupply();

        await settleRetries();
        expect(result.current).toEqual({ kind: 'loading' });
        expect(fetchMock).not.toHaveBeenCalled();
        expect(mocks.getRpc).not.toHaveBeenCalled();
    });

    it('should drop the previous cluster figure when the cluster changes', async () => {
        const { rerender, result } = renderSupply();
        await waitForHook(() => expect(result.current.kind).toBe('ready'));

        // The next cluster never answers, so a figure carried over would surface here — one cluster's
        // supply beside another's stake is the mismatch this key exists to prevent.
        fetchMock.mockReturnValue(new Promise(() => {}));
        mocks.cluster = clusterContext({
            cluster: Cluster.Devnet,
            connectableUrl: DEVNET_URL,
            status: ClusterStatus.Connected,
            url: DEVNET_URL,
        });
        rerender();

        expect(result.current).toEqual({ kind: 'loading' });
        await waitForHook(() =>
            expect(fetchMock).toHaveBeenCalledWith(`/api/supply?cluster=${Cluster.Devnet}`, expect.anything()),
        );
    });

    // A known cluster repointed at a local validator keeps the same cluster, so only the endpoint in the
    // key can tell the two requests apart.
    it('should ask again when only the endpoint changes', async () => {
        const { rerender, result } = renderSupply();
        await waitForHook(() => expect(result.current.kind).toBe('ready'));

        mocks.cluster = clusterContext({
            cluster: Cluster.Mainnet,
            connectableUrl: LOCAL_URL,
            status: ClusterStatus.Connecting,
            url: LOCAL_URL,
        });
        rerender();

        await waitForHook(() => expect(mocks.getRpc).toHaveBeenCalledWith({ provider: 'default', url: LOCAL_URL }));
    });

    // A retry re-asks for the same answer. The route logged each, so a client report would turn one
    // outage into one report per visitor.
    it.each([
        ['a call the node refuses to serve', 502],
        ['a cluster with no endpoint configured', 500],
        ['a cluster that does not serve getSupply', 501],
    ])('should neither retry nor report %s, which the route already logged', async (_reason, status) => {
        fetchMock.mockResolvedValue({ ok: false, status } as Response);

        const { result } = renderSupply();
        // `unavailable`, not a `failed` without a retry: the card picks its message off `kind`.
        await waitForHook(() => expect(result.current).toEqual({ kind: 'unavailable' }));
        await settleRetries();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(Logger.error).not.toHaveBeenCalled();
        expect(Logger.warn).not.toHaveBeenCalled();
    });

    it.each([
        ['an upstream failure, since the next attempt can answer differently', 503],
        ['a deadline the route reported, since a node slow once may answer the next call', 504],
        ['a rate limit, which clears on its own', 429],
    ])('should retry %s', async (_reason, status) => {
        fetchMock.mockResolvedValueOnce({ ok: false, status } as Response);

        const { result } = renderSupply();

        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    // Unclassified, so most likely the connection rather than the answer.
    it('should retry a request that never reached the route', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

        const { result } = renderSupply();

        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should be unavailable, without a retry, when an endpoint asked directly does not serve getSupply', async () => {
        mocks.cluster = connectedTo(Cluster.Devnet, LOCAL_URL);
        mocks.getSupply.mockReturnValue({ send: () => Promise.reject(new RpcMethodUnavailableError('getSupply')) });

        const { result } = renderSupply();

        await waitForHook(() => expect(result.current).toEqual({ kind: 'unavailable' }));
        // Absence is an answer, so nothing reports it as a failure.
        expect(Logger.error).not.toHaveBeenCalled();
    });

    // The route stays quiet about a refusal, because any caller can provoke one. This caller sends a
    // single fixed request, so a refusal reaching it means our own bug or a deploy that left it behind —
    // and nothing else anywhere would say so. It will refuse the next attempt identically.
    it('should report a refusal the route deliberately did not, and not retry it', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 400 } as Response);

        const { result } = renderSupply();
        await waitForHook(() => expect(result.current.kind).toBe('unavailable'));
        await settleRetries();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            reported({ cluster: Cluster.Mainnet, status: 400 }),
        );
    });

    // The bot gate ahead of the route refuses a visitor it misjudges, and this fires once per visitor with
    // no CDN in front of it. Either way round, one gate misfiring must not set the error rate on its own.
    it('should not raise the error rate on a refusal it cannot attribute', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 401 } as Response);

        const { result } = renderSupply();
        await waitForHook(() => expect(result.current.kind).toBe('unavailable'));

        expect(Logger.error).not.toHaveBeenCalled();
    });

    // Nobody's bug, and one throttled region would otherwise report once per visitor.
    it('should not report a rate limit', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 429 } as Response);

        const { result } = renderSupply();
        await waitForHook(() => expect(result.current.kind).toBe('failed'));
        await settleRetries();

        expect(Logger.warn).not.toHaveBeenCalled();
        expect(Logger.error).not.toHaveBeenCalled();
    });

    // A body cut short is the connection giving out, not the route disagreeing, so it is worth another go
    // and worth nobody's attention.
    it('should retry a truncated body without reporting it', async () => {
        fetchMock.mockResolvedValueOnce({
            json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input')),
            ok: true,
        } as unknown as Response);

        const { result } = renderSupply();

        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        expect(Logger.error).not.toHaveBeenCalled();
    });

    // The only failure the server cannot see, so the only one worth reporting from here. It answered once
    // and will answer the same way, so retrying just repeats the report.
    it('should report a body it cannot trust once, without retrying it', async () => {
        fetchMock.mockResolvedValue({ json: () => Promise.resolve({ circulating: 'lots' }), ok: true } as Response);

        const { result } = renderSupply();
        await waitForHook(() => expect(result.current.kind).toBe('unavailable'));
        await settleRetries();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(Logger.error).toHaveBeenCalledTimes(1);
        expect(Logger.error).toHaveBeenCalledWith(expect.any(Error), reported({ cluster: Cluster.Mainnet }));
    });

    it("should not retry at the visitor's own node, where each attempt is another scan", async () => {
        mocks.cluster = customCluster();
        mocks.getSupply.mockReturnValue({ send: () => Promise.reject(new Error('rpc down')) });

        const { result } = renderSupply();
        await waitForHook(() => expect(result.current.kind).toBe('failed'));
        await settleRetries();

        expect(mocks.getSupply).toHaveBeenCalledTimes(1);
        // That endpoint is the visitor's own, and its URL can carry their key.
        expect(Logger.error).not.toHaveBeenCalled();
    });

    // A local validator on a known cluster: no route saw the request, so this is the only place it can be
    // recorded, and the endpoint is not the visitor's private business the way a custom one is.
    it('should report a direct failure on a known cluster', async () => {
        mocks.cluster = clusterContext({
            cluster: Cluster.Devnet,
            connectableUrl: LOCAL_URL,
            status: ClusterStatus.Connected,
            url: LOCAL_URL,
        });
        mocks.getSupply.mockReturnValue({ send: () => Promise.reject(new Error('rpc down')) });

        const { result } = renderSupply();
        await waitForHook(() => expect(result.current.kind).toBe('failed'));

        expect(Logger.error).toHaveBeenCalledWith(expect.any(Error), reported({ cluster: Cluster.Devnet }));
    });

    it('should keep supply already in hand when a revalidation fails', async () => {
        // SWR reports a failed revalidation alongside the data it already holds.
        const { result } = renderHookWithRevalidate(() => useSupply(), FAST_RETRY);
        await waitForHook(() => expect(result.current.state.kind).toBe('ready'));

        fetchMock.mockResolvedValue({ ok: false, status: 502 } as Response);
        await act(async () => {
            await result.current.revalidate(['supply', Cluster.Mainnet, MAINNET_URL]);
        });

        // The key is written out here, so it has to be checked: `mutate` on one the hook does not use is
        // a no-op, and the assertion below would then hold because nothing ever failed.
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(result.current.state).toEqual({ kind: 'ready', supply: { circulating: 1n, total: 3n } });
    });

    // Nothing caches a ledger scan at someone's own node, so the defaults would repeat it per tab switch,
    // and per laptop waking, VPN flap or phone changing network.
    it("should not re-scan the visitor's own node when the tab regains focus or the connection comes back", async () => {
        mocks.cluster = customCluster();

        const { result } = renderSupply(UNTHROTTLED_FOCUS);
        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        expect(mocks.getSupply).toHaveBeenCalledTimes(1);

        await refocusTab();
        await act(async () => window.dispatchEvent(new Event('online')));
        await settleRetries();

        expect(mocks.getSupply).toHaveBeenCalledTimes(1);
    });

    // The other half: revisiting inside one session would otherwise re-scan off the cached figure.
    it("should not re-scan the visitor's own node when the page is revisited", async () => {
        mocks.cluster = customCluster();
        // One Map for both mounts, and no deduping, so only staleness can hold the second request back.
        const cache = new Map();
        const sharedCache: SWRConfiguration = { dedupingInterval: 0, provider: () => cache };

        const { result: firstVisit, unmount } = renderSupply(sharedCache);
        await waitForHook(() => expect(firstVisit.current.kind).toBe('ready'));
        unmount();

        const { result } = renderSupply(sharedCache);
        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        await settleRetries();

        expect(mocks.getSupply).toHaveBeenCalledTimes(1);
    });

    // The other side of the trade: behind the cache a refresh is free.
    it('should refresh through the route when the tab regains focus', async () => {
        const { result } = renderSupply(UNTHROTTLED_FOCUS);
        await waitForHook(() => expect(result.current.kind).toBe('ready'));
        expect(fetchMock).toHaveBeenCalledTimes(1);

        await refocusTab();

        await waitForHook(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    });

    // An endpoint failing this often will not answer the next attempt either, and a tab may sit open for
    // hours. Uncapped, the route is asked forever, once per interval, per open tab.
    //
    // Deduping off, and the count pinned rather than sampled twice: deduping throttles the retries to one
    // per interval, which leaves any short window unable to tell a retry that stopped from one still
    // waiting its turn — so the sampled version passed whenever the cap was gone.
    it('should stop retrying a failure that keeps repeating, and ask again when the visitor retries it', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 503 } as Response);

        const { result } = renderSupply({ dedupingInterval: 0 });
        await waitForHook(() => expect(result.current.kind).toBe('failed'));
        await settleRetries();

        expect(fetchMock).toHaveBeenCalledTimes(ERROR_RETRY_COUNT + 1);
        const state = result.current;
        expect(state).toEqual({ kind: 'failed', retry: expect.any(Function) });
        if (state.kind !== 'failed') throw new Error(`expected a retryable failure, got ${state.kind}`);
        fetchMock.mockResolvedValue(supplyResponse());
        await act(async () => state.retry());

        await waitForHook(() => expect(result.current.kind).toBe('ready'));
    });
});

function renderSupply(overrides: SWRConfiguration = {}) {
    return renderHook(() => useSupply(), { wrapper: swrWrapper({ ...FAST_RETRY, ...overrides }) });
}

/** A settled custom endpoint, which goes straight to the node. */
function customCluster() {
    return clusterContext({
        cluster: Cluster.Custom,
        connectableUrl: 'https://my-node.test',
        status: ClusterStatus.Connected,
        url: 'https://my-node.test',
    });
}

function supplyResponse(): Response {
    const payload = { circulating: '1', total: '3' };
    return { json: () => Promise.resolve(payload), ok: true } as Response;
}

// What the node reports; `Supply` keeps only the counts something reads.
function rpcSupply() {
    return { circulating: 1n, nonCirculating: 2n, total: 3n };
}
