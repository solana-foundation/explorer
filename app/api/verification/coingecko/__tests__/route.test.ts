import { gen } from '@__fixtures__/gen';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { Logger } from '@/app/shared/lib/logger';

import { GET } from '../[address]/route';

const VALID_ADDRESS = gen.address(1);
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

function mockFetch(status: number, body: Record<string, unknown> = {}) {
    fetchMock.mockResolvedValueOnce({ json: async () => body, ok: status >= 200 && status < 300, status } as Response);
}
function callRoute(address: string) {
    return GET(new Request(`http://localhost/api/verification/coingecko/${address}`), {
        params: Promise.resolve({ address }),
    });
}

describe('CoinGecko verification route (gt_verified)', () => {
    beforeEach(() => vi.stubEnv('COINGECKO_API_KEY', 'test-key'));
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.clearAllMocks();
    });

    it('should return 400 for an invalid address', async () => {
        expect((await callRoute('nope')).status).toBe(400);
    });

    it('should call the keyless GeckoTerminal endpoint when COINGECKO_API_KEY is unset', async () => {
        vi.stubEnv('COINGECKO_API_KEY', '');
        mockFetch(200, { data: { attributes: { gt_verified: true } } });
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(200);
        const call = fetchMock.mock.calls[0];
        assert.isDefined(call);
        const [url, options] = call;
        expect(url).toBe(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/${VALID_ADDRESS}/info`);
        expect((options?.headers as Record<string, string>)?.['x-cg-pro-api-key']).toBeUndefined();
        expect(await r.json()).toEqual({ verified: true });
    });

    it('should call the pro onchain /info endpoint with x-cg-pro-api-key', async () => {
        mockFetch(200, { data: { attributes: { gt_verified: true } } });
        await callRoute(VALID_ADDRESS);
        const call = fetchMock.mock.calls[0];
        assert.isDefined(call);
        const [url, options] = call;
        expect(url).toBe(`https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/${VALID_ADDRESS}/info`);
        expect((options?.headers as Record<string, string>)['x-cg-pro-api-key']).toBe('test-key');
    });

    it('should return verified:true when gt_verified is true', async () => {
        mockFetch(200, { data: { attributes: { gt_verified: true } } });
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(200);
        expect(await r.json()).toEqual({ verified: true });
    });

    it('should return verified:false when gt_verified is false', async () => {
        mockFetch(200, { data: { attributes: { gt_verified: false } } });
        expect(await (await callRoute(VALID_ADDRESS)).json()).toEqual({ verified: false });
    });

    it('should return verified:false when gt_verified is absent', async () => {
        mockFetch(200, { data: { attributes: {} } });
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(200);
        expect(await r.json()).toEqual({ verified: false });
    });

    it('should return verified:false when gt_verified is null without a 502', async () => {
        mockFetch(200, { data: { attributes: { gt_verified: null } } });
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(200);
        expect(await r.json()).toEqual({ verified: false });
    });

    it('should pass through coingecko_coin_id as coinGeckoId', async () => {
        mockFetch(200, { data: { attributes: { coingecko_coin_id: 'usd-coin', gt_verified: true } } });
        expect(await (await callRoute(VALID_ADDRESS)).json()).toEqual({ coinGeckoId: 'usd-coin', verified: true });
    });

    it('should omit coinGeckoId when coingecko_coin_id is null', async () => {
        mockFetch(200, { data: { attributes: { coingecko_coin_id: null, gt_verified: true } } });
        expect(await (await callRoute(VALID_ADDRESS)).json()).toEqual({ verified: true });
    });

    it('should pass through a 404', async () => {
        mockFetch(404);
        expect((await callRoute(VALID_ADDRESS)).status).toBe(404);
    });

    it('should return 429 and log to sentry when rate limited', async () => {
        mockFetch(429);
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(429);
        expect(Logger.warn).toHaveBeenCalledWith('[api:coingecko] Rate limit exceeded', { sentry: true });
    });

    it.each([408, 500, 502, 503])('should pass through %i and report it to sentry as a warning', async status => {
        mockFetch(status);
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(status);
        expect(Logger.warn).toHaveBeenCalledWith(`[api:coingecko] Upstream returned ${status}`, {
            sentry: true,
            sentryExtras: { address: VALID_ADDRESS },
        });
        expect(Logger.panic).not.toHaveBeenCalled();
    });

    it('should pass through a 403 and log panic', async () => {
        mockFetch(403);
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(403);
        expect(Logger.panic).toHaveBeenCalledWith(new Error('CoinGecko onchain info API error: 403'));
    });

    it('should return 502 on a schema mismatch', async () => {
        mockFetch(200, { unexpected: 'shape' });
        expect((await callRoute(VALID_ADDRESS)).status).toBe(502);
    });

    it('should return 502 and log when the upstream body is not valid JSON', async () => {
        fetchMock.mockResolvedValueOnce({
            json: async () => {
                throw new SyntaxError('Unexpected token < in JSON');
            },
            ok: true,
            status: 200,
        } as unknown as Response);
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(502);
        expect(Logger.warn).toHaveBeenCalledWith('[api:coingecko] Failed to parse upstream JSON', {
            sentry: true,
            sentryExtras: { address: VALID_ADDRESS },
        });
    });

    it('should return 504 with ERROR_CACHE_HEADERS on timeout', async () => {
        fetchMock.mockRejectedValueOnce(new DOMException('Signal timed out.', 'TimeoutError'));
        const r = await callRoute(VALID_ADDRESS);
        expect(r.status).toBe(504);
        expect(r.headers.get('Cache-Control')).toBe('public, max-age=30, s-maxage=30');
    });

    it('should return 500 when fetch throws', async () => {
        fetchMock.mockRejectedValueOnce(new Error('net'));
        expect((await callRoute(VALID_ADDRESS)).status).toBe(500);
    });

    it('should return 502 with short negative cache when the upstream connection times out', async () => {
        const connectTimeoutError = Object.assign(new Error('Connect Timeout Error'), {
            code: 'UND_ERR_CONNECT_TIMEOUT',
        });
        fetchMock.mockRejectedValueOnce(new TypeError('fetch failed', { cause: connectTimeoutError }));

        const response = await callRoute(VALID_ADDRESS);

        expect(response.status).toBe(502);
        expect(await response.json()).toEqual({ error: 'Upstream connection failed' });
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=30, s-maxage=30');
        expect(Logger.warn).toHaveBeenCalledWith('[api:coingecko] Upstream connection failed', {
            sentry: true,
            sentryExtras: { address: VALID_ADDRESS },
        });
        expect(Logger.panic).not.toHaveBeenCalled();
    });
});
