import { getRpc } from '@shared/lib/rpc';
import {
    getOptionEncoder,
    getU64Encoder,
    none,
    SOLANA_ERROR__JSON_RPC__INTERNAL_ERROR,
    SOLANA_ERROR__JSON_RPC__METHOD_NOT_FOUND,
    SolanaError,
    some,
} from '@solana/kit';
import { FEATURE_PROGRAM_ID } from '@utils/parseFeatureAccount';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectionFailure, httpError, reported } from '@/app/__tests__/rpc-errors';
import { toBase64 } from '@/app/shared/lib/bytes';
import { Logger } from '@/app/shared/lib/logger';
import { ROUTE_TIMEOUT_MS, UPSTREAM_TIMEOUT_MS } from '@/app/shared/lib/timeouts';
import { Cluster } from '@/app/utils/cluster';

import { GET, maxDuration } from '../route';

const mocks = { getAccountInfo: vi.fn(), send: vi.fn() };

vi.mock('@/app/shared/lib/rpc/get-rpc', () => ({ getRpc: vi.fn() }));
vi.mocked(getRpc).mockImplementation(() => ({ getAccountInfo: mocks.getAccountInfo }) as never);

// Stubbed, so a local `.env` cannot decide what the route resolves to — an empty one would fail these
// tests for a reason that has nothing to do with the route.
const MAINNET_RPC_URL = 'https://mainnet.test/rpc';
const TESTNET_RPC_URL = 'https://testnet.test/rpc';

const FEATURE = '8KTXNkRZFexjDHadwxurDbhuchNWptwkzPxVTgVDCMy9';

const NO_STORE = 'no-store, max-age=0';
const ERROR_CACHE = 'public, max-age=30, s-maxage=30';

const optionEncoder = getOptionEncoder(getU64Encoder());

/** A feature account the feature program owns, holding the bincode `Option<u64>` the decoder reads. */
function featureAccount(slot: bigint | undefined) {
    const data = toBase64(optionEncoder.encode(slot === undefined ? none() : some(slot)));
    return { value: { data: [data, 'base64'], owner: FEATURE_PROGRAM_ID } };
}

describe('GET /api/feature-activation-slot', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('MAINNET_RPC_URL', MAINNET_RPC_URL);
        vi.stubEnv('TESTNET_RPC_URL', TESTNET_RPC_URL);
        mocks.getAccountInfo.mockReturnValue({ send: mocks.send });
        mocks.send.mockResolvedValue(featureAccount(0n));
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
    });

    // Otherwise a route that resolved every cluster to mainnet would pass the whole suite, and a cluster
    // would read another's gate — the very mix-up this route exists to end.
    it.each([
        ['mainnet-beta', Cluster.Mainnet, MAINNET_RPC_URL],
        ['testnet', Cluster.Testnet, TESTNET_RPC_URL],
    ])('should dial the endpoint configured for %s', async (_name, cluster, expectedUrl) => {
        await GET(createRequest(cluster));

        expect(getRpc).toHaveBeenCalledWith(expectedUrl);
    });

    it.each([
        ['an activated slot', 7n, { slot: '7' }],
        ['slot 0, where local validators activate every feature', 0n, { slot: '0' }],
    ])('should return %s as a string', async (_case, slot, expected) => {
        mocks.send.mockResolvedValueOnce(featureAccount(slot));

        const response = await GET(createRequest(Cluster.Mainnet));

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual(expected);
    });

    it.each([
        ['the feature program owns the account but holds no slot', () => featureAccount(undefined)],
        ['no account exists at the address', () => ({ value: null })],
        [
            'someone funded the address before the gate was staged, leaving a System-owned account',
            () => ({ value: { data: ['', 'base64'], owner: '11111111111111111111111111111111' } }),
        ],
    ])('should return null when %s', async (_case, account) => {
        mocks.send.mockResolvedValueOnce(account());

        const response = await GET(createRequest(Cluster.Mainnet));

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ slot: null });
    });

    it('should cache a successful response at the CDN', async () => {
        const response = await GET(createRequest(Cluster.Mainnet));

        expect(response.headers.get('Cache-Control')).toBe(
            'public, max-age=60, s-maxage=300, stale-while-revalidate=3600',
        );
    });

    // The value, not just the presence: one set above the function's own budget lets the platform kill
    // the invocation before the classified answer is written.
    it('should bound the call with a deadline, so a wedged node cannot hold the function open', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');

        await GET(createRequest(Cluster.Mainnet));

        expect(mocks.send).toHaveBeenCalledWith({ abortSignal: expect.any(AbortSignal) });
        expect(timeout).toHaveBeenCalledWith(UPSTREAM_TIMEOUT_MS);
    });

    it('should keep the RPC bound under the function duration, and that under the browser’s', () => {
        expect(UPSTREAM_TIMEOUT_MS).toBeLessThan(maxDuration * 1000);
        expect(maxDuration * 1000).toBeLessThan(ROUTE_TIMEOUT_MS);
    });

    describe('requests it will not answer', () => {
        it.each([
            ['the cluster param is missing', `?feature=${FEATURE}`],
            ['the feature param is missing', `?cluster=${Cluster.Mainnet}`],
        ])('should return an uncached 400 when %s', async (_case, query) => {
            const response = await GET(new Request(`http://localhost:3000/api/feature-activation-slot${query}`));

            expect(response.status).toBe(400);
            expect(await response.json()).toEqual({ error: 'Invalid query params' });
            expect(response.headers.get('Cache-Control')).toBe(NO_STORE);
            expect(mocks.getAccountInfo).not.toHaveBeenCalled();
        });

        // The CDN keys on the whole URL, so every extra spelling of one request is another miss. One shape
        // gets answered, and nothing else reaches the node.
        it.each([
            ['an unexpected extra param', `?cluster=${Cluster.Mainnet}&feature=${FEATURE}&bust=1`],
            ['the params in another order', `?feature=${FEATURE}&cluster=${Cluster.Mainnet}`],
            ['a repeated param', `?cluster=${Cluster.Mainnet}&feature=${FEATURE}&cluster=${Cluster.Mainnet}`],
            ['a percent-encoded digit', `?cluster=%30&feature=${FEATURE}`],
        ])('should refuse %s without asking the node', async (_reason, query) => {
            const response = await GET(new Request(`http://localhost:3000/api/feature-activation-slot${query}`));

            expect(response.status).toBe(400);
            expect(await response.json()).toEqual({ error: 'Invalid query params' });
            expect(mocks.getAccountInfo).not.toHaveBeenCalled();
        });

        it('should return an uncached 400 for a feature that is not an address', async () => {
            const response = await GET(
                new Request(
                    `http://localhost:3000/api/feature-activation-slot?cluster=${Cluster.Mainnet}&feature=nope`,
                ),
            );

            expect(response.status).toBe(400);
            expect(await response.json()).toEqual({ error: 'Invalid feature address' });
            expect(response.headers.get('Cache-Control')).toBe(NO_STORE);
            expect(mocks.getAccountInfo).not.toHaveBeenCalled();
        });

        // A valid address Explorer never reads would otherwise reach the node and the cache, letting a
        // caller cycle addresses to force fresh RPC reads.
        it('should return an uncached 400 for a feature this route does not serve', async () => {
            const response = await GET(
                new Request(
                    `http://localhost:3000/api/feature-activation-slot?cluster=${Cluster.Mainnet}&feature=txv1aq4pp281K9um3tnPgkfX8UqtFT6wcVW3hNezGLL`,
                ),
            );

            expect(response.status).toBe(400);
            expect(await response.json()).toEqual({ error: 'Unsupported feature' });
            expect(response.headers.get('Cache-Control')).toBe(NO_STORE);
            expect(mocks.getAccountInfo).not.toHaveBeenCalled();
        });

        // The server must never resolve a custom endpoint: its URL comes from the caller. An unknown
        // cluster is the same refusal for the same reason.
        it.each([
            ['the custom cluster', Cluster.Custom.toString()],
            ['an unknown cluster', '999'],
            ['a param that is not an integer', '0x0'],
            ['a leading-zero param, which Number() would coerce', '01'],
        ])('should return an uncached 400 for %s', async (_reason, cluster) => {
            const response = await GET(
                new Request(`http://localhost:3000/api/feature-activation-slot?cluster=${cluster}&feature=${FEATURE}`),
            );

            expect(response.status).toBe(400);
            expect(await response.json()).toEqual({ error: 'Invalid cluster' });
            expect(response.headers.get('Cache-Control')).toBe(NO_STORE);
            expect(mocks.getAccountInfo).not.toHaveBeenCalled();
        });

        // Anyone can ask for these, so a report would be a way for anyone to raise an alert.
        it.each([
            ['a query that is not the canonical shape', `?cluster=${Cluster.Mainnet}&feature=${FEATURE}&bust=1`],
            ['a feature that is not an address', `?cluster=${Cluster.Mainnet}&feature=nope`],
            [
                'a feature this route does not serve',
                `?cluster=${Cluster.Mainnet}&feature=txv1aq4pp281K9um3tnPgkfX8UqtFT6wcVW3hNezGLL`,
            ],
            ['a cluster the server must not resolve', `?cluster=999&feature=${FEATURE}`],
        ])('should keep the refusal for %s out of Sentry', async (_reason, query) => {
            await GET(new Request(`http://localhost:3000/api/feature-activation-slot${query}`));

            expect(Logger.warn).toHaveBeenCalled();
            expect(vi.mocked(Logger.warn).mock.calls.map(([, context]) => context)).not.toContainEqual(
                expect.objectContaining({ sentry: true }),
            );
            expect(Logger.error).not.toHaveBeenCalled();
        });
    });

    // A cluster we own with no endpoint set: every size limit on it omits the gate until someone fixes
    // that, and no caller can provoke it, so this is the one refusal that has to reach Sentry.
    it('should report a known cluster with no endpoint configured', async () => {
        vi.stubEnv('TESTNET_RPC_URL', '');

        const response = await GET(createRequest(Cluster.Testnet));

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ error: 'Cluster not configured' });
        expect(response.headers.get('Cache-Control')).toBe(ERROR_CACHE);
        expect(Logger.error).toHaveBeenCalledWith(expect.any(Error), reported({ cluster: Cluster.Testnet.toString() }));
        expect(mocks.getAccountInfo).not.toHaveBeenCalled();
    });

    describe('upstream failures', () => {
        // Warned, never escalated: this route is public, so a slow node must not become a way to page
        // anyone. Cached briefly, so one visitor's retries cost a cache hit rather than another call.
        it('should warn and briefly cache a 504 when the node misses the deadline', async () => {
            mocks.send.mockRejectedValueOnce(new DOMException('The operation timed out.', 'TimeoutError'));

            const response = await GET(createRequest(Cluster.Testnet));

            expect(response.status).toBe(504);
            expect(response.headers.get('Cache-Control')).toBe(ERROR_CACHE);
            expect(Logger.warn).toHaveBeenCalledWith(
                expect.any(String),
                reported({ cluster: Cluster.Testnet.toString() }),
            );
            expect(Logger.error).not.toHaveBeenCalled();
        });

        // 503 rather than 502: the client retries this tier and leaves the refusal tier alone, which it
        // cannot do if both answer with one status.
        it('should warn and briefly cache a 503 on a transient RPC error', async () => {
            mocks.send.mockRejectedValueOnce(
                new SolanaError(SOLANA_ERROR__JSON_RPC__INTERNAL_ERROR, { __serverMessage: 'Internal error' }),
            );

            const response = await GET(createRequest(Cluster.Mainnet));

            expect(response.status).toBe(503);
            expect(await response.json()).toEqual({ error: 'Upstream RPC error' });
            expect(response.headers.get('Cache-Control')).toBe(ERROR_CACHE);
            expect(Logger.warn).toHaveBeenCalledWith(expect.any(String), reported({ rpcError: expect.any(String) }));
            expect(Logger.error).not.toHaveBeenCalled();
        });

        // Needs a configuration change, not a page — a node that will not serve getAccountInfo, or will
        // not take the credentials, is the likely one here.
        it.each([
            [
                'a method the node will not serve',
                new SolanaError(SOLANA_ERROR__JSON_RPC__METHOD_NOT_FOUND, { __serverMessage: 'Method not found' }),
            ],
            ['credentials the node will not take', httpError(401)],
        ])('should report, and briefly cache, %s', async (_reason, error) => {
            mocks.send.mockRejectedValueOnce(error);

            const response = await GET(createRequest(Cluster.Mainnet));

            expect(response.status).toBe(502);
            expect(response.headers.get('Cache-Control')).toBe(ERROR_CACHE);
            expect(Logger.error).toHaveBeenCalledWith(expect.anything(), reported({ reason: 'rpc-refused' }));
        });

        // Nothing here can say the next attempt fails the same way, so 502 stays reserved for a refusal.
        it('should report an unrecognised connection failure, and leave it re-askable', async () => {
            mocks.send.mockRejectedValueOnce(connectionFailure('ENOTFOUND'));

            const response = await GET(createRequest(Cluster.Mainnet));

            expect(response.status).toBe(503);
            expect(await response.json()).toEqual({ error: 'Failed to read the feature account' });
            expect(Logger.error).toHaveBeenCalledWith(expect.any(Error), reported({ reason: 'unclassified' }));
        });
    });
});

function createRequest(cluster: Cluster) {
    return new Request(`http://localhost:3000/api/feature-activation-slot?cluster=${cluster}&feature=${FEATURE}`);
}
