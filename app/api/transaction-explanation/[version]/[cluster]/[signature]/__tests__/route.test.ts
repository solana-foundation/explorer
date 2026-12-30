import { gen } from '@__fixtures__/gen';
import { explainTransaction, getExplanationVersion, MODEL_TIMEOUT_MS } from '@features/transaction-explanation/server';
import { Cluster } from '@utils/cluster';
import { checkBotId } from 'botid/server';
import { after } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reported } from '@/app/__tests__/rpc-errors';
import { Logger } from '@/app/shared/lib/logger';
import { flush } from '@/app/shared/lib/sentry';

import { GET, maxDuration } from '../route';

const inspectTransaction = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/server', async importOriginal => ({
    ...(await importOriginal<typeof import('next/server')>()),
    after: vi.fn(),
}));
vi.mock('@/app/shared/lib/sentry', () => ({ flush: vi.fn() }));
vi.mock('botid/server', () => ({ checkBotId: vi.fn() }));
vi.mock('@/app/entity-inspector/server', () => ({ getTransactionInspector: async () => inspectTransaction }));
vi.mock('@/app/shared/lib/logger', () => ({ Logger: { panic: vi.fn(), warn: vi.fn() } }));
vi.mock('@features/transaction-explanation/server', async importOriginal => ({
    ...(await importOriginal<typeof import('@features/transaction-explanation/server')>()),
    explainTransaction: vi.fn(),
}));

const SIGNATURE = '5DUyKAoiJK1teBs1d3UGX2W1q3TdoUndiV2s5SEoTmdDbKdQ3C3QDT2g4UKEubUpG7foypAmZoXPXKdooPrWnhoB';
const MODEL = 'claude-haiku-5-5';
const VERSION = getExplanationVersion(MODEL);
const HUMAN = { bypassed: false, isBot: false, isHuman: true, isVerifiedBot: false } as const;
const EXPLANATION = {
    failure: null,
    headline: [{ text: 'Paid a fee', type: 'text' as const }],
    kind: 'other' as const,
    note: null,
    steps: [],
};

function hostFailure(): Error {
    return Object.assign(new Error('getaddrinfo ENOTFOUND key.rpc.address'), { code: 'ENOTFOUND' });
}

function get({
    cluster = 'mainnet-beta',
    headers = { 'x-is-human': 'token' } as Record<string, string>,
    query = '',
    signature = SIGNATURE,
    version = VERSION,
} = {}) {
    const request = new Request(
        `http://localhost/api/transaction-explanation/${version}/${cluster}/${signature}${query}`,
        { headers },
    );
    return GET(request, { params: Promise.resolve({ cluster, signature, version }) });
}

describe('GET /api/transaction-explanation/[version]/[cluster]/[signature]', () => {
    beforeEach(() => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', 'true');
        vi.stubEnv('NEXT_PUBLIC_BOTID_ENABLED', 'true');
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_MODEL', MODEL);
        vi.mocked(checkBotId).mockResolvedValue(HUMAN);
        inspectTransaction.mockResolvedValue({ balanceChanges: [], payload: {} });
        vi.mocked(explainTransaction).mockResolvedValue({
            isDegraded: false,
            kind: 'response',
            response: { explanation: EXPLANATION, status: 'ok' },
        });
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.clearAllMocks();
    });

    it('should let the function run longer than the time limits of its steps', () => {
        const transactionFetchMs = 5000;
        const idlFetchMs = 5000;
        const nameLookupMs = 5000;

        expect(maxDuration * 1000).toBeGreaterThan(transactionFetchMs + idlFetchMs + nameLookupMs + MODEL_TIMEOUT_MS);
    });

    it('should explain the requested transaction and no other', async () => {
        const inspected = { balanceChanges: [], payload: {} };
        inspectTransaction.mockResolvedValue(inspected);

        await get();

        expect(inspectTransaction).toHaveBeenCalledWith(SIGNATURE, 'mainnet-beta');
        expect(vi.mocked(explainTransaction).mock.calls[0]?.[0]).toEqual({ cluster: Cluster.Mainnet, model: MODEL });
        expect(vi.mocked(explainTransaction).mock.calls[0]?.[1]).toBe(inspected);
    });

    it('should answer a valid explanation with a one-year browser and shared cache, the signature tag and no CORS header', async () => {
        const response = await get();

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ explanation: EXPLANATION, status: 'ok' });
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=31536000, s-maxage=31536000');
        expect(response.headers.get('Vercel-Cache-Tag')).toBe(SIGNATURE);
        expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);
    });

    it('should answer 404 and report nothing when the feature is off', async () => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', 'false');

        expect((await get()).status).toBe(404);
        expect(checkBotId).not.toHaveBeenCalled();
        expect(Logger.panic).not.toHaveBeenCalled();
    });

    it.each([
        ['a cluster other than mainnet', { cluster: 'devnet' }],
        ['a signature that is not valid', { signature: 'not-a-signature' }],
        ['a version 2 ID in hex, which has a second cache entry', { signature: gen.transactionId(1) }],
    ])('should answer 400 and fetch nothing for %s', async (_name, request) => {
        expect((await get(request)).status).toBe(400);
        expect(inspectTransaction).not.toHaveBeenCalled();
    });

    it.each([
        ['prompt', `0-${MODEL}`],
        ['model', getExplanationVersion('z-ai/glm-5.4')],
    ])('should answer 410 for the version of another %s', async (_name, version) => {
        expect((await get({ version })).status).toBe(410);
        expect(inspectTransaction).not.toHaveBeenCalled();
    });

    it.each([
        ['a query string while no cache version is set', '', '?v=1'],
        ['no query string while a cache version is set', '2', ''],
        ['another cache version', '2', '?v=1'],
        ['a second parameter', '2', '?v=2&x=1'],
    ])('should answer 410 and fetch nothing for %s', async (_name, cacheVersion, query) => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION', cacheVersion);

        expect((await get({ query })).status).toBe(410);
        expect(inspectTransaction).not.toHaveBeenCalled();
    });

    it('should answer a request that carries the cache version of the environment', async () => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION', '2');

        expect((await get({ query: '?v=2' })).status).toBe(200);
    });

    it.each([
        ['has no challenge result', () => undefined, {}],
        [
            'comes from a bot',
            () => vi.mocked(checkBotId).mockResolvedValue({ ...HUMAN, isBot: true, isHuman: false }),
            undefined,
        ],
        [
            'comes from a verified bot',
            () => vi.mocked(checkBotId).mockResolvedValue({ ...HUMAN, isVerifiedBot: true } as never),
            undefined,
        ],
    ])('should refuse a request that %s, before it fetches the transaction', async (_name, arrange, headers) => {
        arrange();

        expect((await get(headers ? { headers } : {})).status).toBe(401);
        expect(inspectTransaction).not.toHaveBeenCalled();
        expect(explainTransaction).not.toHaveBeenCalled();
    });

    it('should answer 404 with no-store for a transaction that is not found or not finalized', async () => {
        inspectTransaction.mockResolvedValue(null);

        const response = await get();

        expect(response.status).toBe(404);
        expect(response.headers.get('Cache-Control')).toContain('no-store');
        expect(explainTransaction).not.toHaveBeenCalled();
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [expect.any(String), reported({ kind: 'transaction-not-found', signature: SIGNATURE })],
        ]);
    });

    it('should report a transaction that the inspector cannot read apart from a failed fetch, with the call site', async () => {
        const error = new TypeError('Cannot read https://key.rpc.address');
        inspectTransaction.mockRejectedValue(error);

        expect((await get()).status).toBe(502);
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [
                expect.any(String),
                reported({
                    error: { message: 'Cannot read <omitted>', name: 'TypeError' },
                    kind: 'transaction-read',
                    stack: expect.stringContaining('route.test.ts'),
                }),
            ],
        ]);
        expect(JSON.stringify(vi.mocked(Logger.warn).mock.calls)).not.toContain('key.rpc.address');
    });

    it('should answer 502 and make no model call when the transaction fetch fails', async () => {
        // The inspector wraps the error of `fetch`, so the code is two causes deep.
        const cause = new TypeError('fetch failed', { cause: hostFailure() });
        const error = new Error('Upstream source is unavailable: fetch failed', { cause });
        inspectTransaction.mockRejectedValue(Object.assign(error, { name: 'SourceUnavailableError' }));

        expect((await get()).status).toBe(502);
        expect(explainTransaction).not.toHaveBeenCalled();
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [
                expect.any(String),
                reported({
                    error: {
                        code: 'ENOTFOUND',
                        message: 'Upstream source is unavailable: fetch failed',
                        name: 'SourceUnavailableError',
                    },
                    kind: 'transaction-fetch',
                    signature: SIGNATURE,
                }),
            ],
        ]);
    });

    it('should answer 503 before it fetches the transaction, and report it, when the BotID check throws', async () => {
        vi.mocked(checkBotId).mockRejectedValue(new SyntaxError('not JSON'));

        expect((await get()).status).toBe(503);
        expect(inspectTransaction).not.toHaveBeenCalled();

        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [expect.any(String), reported({ kind: 'bot-check', signature: SIGNATURE })],
        ]);
    });

    it('should flush the Sentry reports after the response', async () => {
        await get();

        expect(flush).not.toHaveBeenCalled();
        const [task] = vi.mocked(after).mock.calls[0] ?? [];
        await (typeof task === 'function' ? task() : task);
        expect(flush).toHaveBeenCalledTimes(1);
    });

    it('should report a failed model call with the answer of the provider', async () => {
        const providerAnswer = { body: 'no such model', status: 404 };
        const error = { code: 'ENOTFOUND', message: 'fetch failed', name: 'TypeError' };
        vi.mocked(explainTransaction).mockResolvedValue({ error, kind: 'error', providerAnswer });

        await get();

        const cause = { ...error, providerAnswer };
        const [reportedError, context] = vi.mocked(Logger.panic).mock.calls[0] ?? [];
        expect(reportedError?.cause).toEqual(cause);
        expect(context).toEqual({ sentryExtras: { error: cause, signature: SIGNATURE } });
    });

    it.each(['rejected', 'too-large'] as const)(
        'should keep a %s answer in the browser and shared caches for 15 minutes',
        async status => {
            vi.mocked(explainTransaction).mockResolvedValue({
                isDegraded: false,
                kind: 'response',
                response: { status },
            });

            const response = await get();

            expect(response.status).toBe(200);
            expect(await response.json()).toEqual({ status });
            expect(response.headers.get('Cache-Control')).toBe('public, max-age=900, s-maxage=900');
        },
    );

    it('should keep a valid answer built from degraded input in the browser and shared caches for 15 minutes', async () => {
        const body = { explanation: EXPLANATION, status: 'ok' as const };
        vi.mocked(explainTransaction).mockResolvedValue({ isDegraded: true, kind: 'response', response: body });

        const response = await get();

        expect(await response.json()).toEqual(body);
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=900, s-maxage=900');
    });

    it.each([
        ['200 for a reached spend limit', { kind: 'paused' }, 200],
        ['502 for a transaction without metadata', { kind: 'metadata-unavailable' }, 502],
        ['502 for a failed IDL fetch', { kind: 'idl-unavailable' }, 502],
        ['503 for an overloaded provider', { kind: 'overloaded' }, 503],
        ['504 for a timeout', { kind: 'timeout' }, 504],
        ['500 for a provider error', { error: { message: '401', name: 'Error' }, kind: 'error' }, 500],
    ] as const)('should answer %s with no-store', async (_name, result, status) => {
        vi.mocked(explainTransaction).mockResolvedValue(result);

        const response = await get();

        expect(response.status).toBe(status);
        expect(response.headers.get('Cache-Control')).toContain('no-store');
        expect(vi.mocked(Logger.panic).mock.calls).toHaveLength(status === 500 ? 1 : 0);
    });
});
