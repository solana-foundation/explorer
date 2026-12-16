import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

const COINBASE_CANDLES_URL = 'https://api.exchange.coinbase.com/products/SOL-USD/candles?granularity=3600';
const fetchMock = vi.fn();

describe('GET /api/sol-history', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', fetchMock);
        fetchMock.mockReset();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('should return the most recent 25 closing prices in chronological order', async () => {
        const candles = Array.from({ length: 30 }, (_, index) => [30 - index, 1, 2, 3, 100 + 30 - index, 4]);
        fetchMock.mockResolvedValue(Response.json(candles));

        const response = await GET();

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual(Array.from({ length: 25 }, (_, index) => 106 + index));
        expect(fetchMock).toHaveBeenCalledWith(COINBASE_CANDLES_URL, { next: { revalidate: 120 } });
        expect(response.headers.get('Cache-Control')).toBe(
            'public, max-age=60, s-maxage=120, stale-while-revalidate=600',
        );
    });

    it('should refuse malformed or insufficient candles instead of drawing an invented history', async () => {
        fetchMock.mockResolvedValue(Response.json(Array.from({ length: 25 }, () => [0, 0, 0, 0, 'bad', 0])));

        const response = await GET();

        expect(response.status).toBe(502);
        expect(await response.json()).toEqual({ error: 'SOL price history is unavailable' });
        expect(response.headers.get('Cache-Control')).toBe('no-store, max-age=0');
    });

    it('should keep upstream errors out of the cache', async () => {
        fetchMock.mockResolvedValue(new Response(null, { status: 429 }));

        const response = await GET();

        expect(response.status).toBe(502);
        expect(response.headers.get('Cache-Control')).toBe('no-store, max-age=0');
    });
});
