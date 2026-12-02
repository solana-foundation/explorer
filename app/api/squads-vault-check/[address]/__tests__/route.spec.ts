import { gen } from '@__fixtures__/gen';
import { CACHE_HEADERS, NO_STORE_HEADERS } from '@shared/lib/http-utils';
import { Logger } from '@shared/lib/logger';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

const VAULT = gen.address(1);
const MULTISIG = gen.address(2);

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('GET /api/squads-vault-check/[address]', () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it('should answer 400 without caching for an address that is not a public key', async () => {
        const response = await callRoute('not-an-address');

        expect(response.status).toBe(400);
        expect(response.headers.get('Cache-Control')).toBe(NO_STORE_HEADERS['Cache-Control']);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should answer the multisig of a vault and cache it for 24 hours', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, { isSquad: true, multisig: MULTISIG, version: 'v3' }));

        const response = await callRoute(VAULT);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ isSquad: true, multisig: MULTISIG, version: 'v3' });
        expect(response.headers.get('Cache-Control')).toContain('s-maxage=86400');
    });

    it('should answer an address that is not a vault and cache it for 4 hours', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, { isSquad: false, version: '' }));

        const response = await callRoute(VAULT);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ isSquad: false });
        expect(response.headers.get('Cache-Control')).toBe(CACHE_HEADERS['Cache-Control']);
    });

    it('should answer an unknown result for 2 hours and warn with the error when the body is an error', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, { error: 'Address not found' }));

        const response = await callRoute(VAULT);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ isSquad: null });
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=7200, s-maxage=7200');
        expect(Logger.warn).toHaveBeenCalledWith('[api:squads-vault-check] Upstream answered with an error body', {
            address: VAULT,
            error: 'Address not found',
        });
        expect(Logger.error).not.toHaveBeenCalled();
    });

    it.each([
        [
            'the vault check answers 502',
            () => Promise.resolve(new Response('Internal Server Error', { status: 502 })),
            '[api:squads-vault-check] Upstream returned 502',
        ],
        [
            'the vault check does not answer in time',
            () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError')),
            '[api:squads-vault-check] Upstream request timed out',
        ],
        [
            'the vault check answers a body that is not JSON',
            () => Promise.resolve(new Response('<html>Bad Gateway</html>', { status: 200 })),
            '[api:squads-vault-check] Upstream answered with a non-JSON body',
        ],
    ])(
        'should answer an unknown result for 1 hour and warn without Sentry when %s',
        async (_, answerRequest, message) => {
            fetchMock.mockImplementation(answerRequest);

            const response = await callRoute(VAULT);

            expect(response.status).toBe(200);
            expect(await response.json()).toEqual({ isSquad: null });
            expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600, s-maxage=3600');
            expect(Logger.warn).toHaveBeenCalledWith(message, { address: VAULT });
            expect(Logger.error).not.toHaveBeenCalled();
        },
    );

    it('should answer an unknown result for 1 hour and warn with the error when the vault check cannot be reached', async () => {
        const error = new TypeError('fetch failed');
        fetchMock.mockRejectedValue(error);

        const response = await callRoute(VAULT);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ isSquad: null });
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600, s-maxage=3600');
        expect(Logger.warn).toHaveBeenCalledWith('[api:squads-vault-check] Upstream connection failed', {
            address: VAULT,
            error,
        });
        expect(Logger.error).not.toHaveBeenCalled();
    });

    it('should answer an unknown result for 1 hour and report to Sentry when the body fails validation', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, { unexpected: 'shape' }));

        const response = await callRoute(VAULT);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ isSquad: null });
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600, s-maxage=3600');
        expect(Logger.error).toHaveBeenCalledWith(
            expect.any(Error),
            expect.objectContaining({ sentry: true, sentryExtras: { address: VAULT } }),
        );
    });
});

function callRoute(address: string): Promise<Response> {
    return GET(new Request(`http://localhost/api/squads-vault-check/${address}`), {
        params: Promise.resolve({ address }),
    });
}

function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status });
}
