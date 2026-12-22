import { NO_STORE_HEADERS } from '@shared/lib/http-utils';
import { NextResponse } from 'next/server';

import { UPSTREAM_TIMEOUT_MS } from '@/app/shared/lib/timeouts';

const COINBASE_CANDLES_URL = 'https://api.exchange.coinbase.com/products/SOL-USD/candles?granularity=3600';
const PRICE_HISTORY_LENGTH = 25;

// All visitors read the same hourly candles. Keeping the browser copy short still gives the CDN a useful
// window while a cached response is refreshed in the background.
const HISTORY_CACHE_HEADERS = {
    'Cache-Control': 'public, max-age=60, s-maxage=120, stale-while-revalidate=600',
};

type Candle = [number, number, number, number, number, number];

function isCandle(value: unknown): value is Candle {
    return (
        Array.isArray(value) &&
        value.length >= 6 &&
        value.slice(0, 6).every(item => typeof item === 'number' && Number.isFinite(item))
    );
}

export async function GET() {
    try {
        const response = await fetch(COINBASE_CANDLES_URL, {
            next: { revalidate: 120 },
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`Coinbase returned ${response.status}`);

        const payload: unknown = await response.json();
        if (!Array.isArray(payload)) throw new Error('Coinbase returned an invalid candle payload');

        // Coinbase returns newest-first candles. The chart consumes chronological values.
        const candles = payload.filter(isCandle).slice(0, PRICE_HISTORY_LENGTH).reverse();
        if (candles.length !== PRICE_HISTORY_LENGTH) throw new Error('Coinbase returned too few valid candles');

        return NextResponse.json(
            candles.map(([, , , , close]) => close),
            { headers: HISTORY_CACHE_HEADERS },
        );
    } catch {
        return NextResponse.json(
            { error: 'SOL price history is unavailable' },
            { headers: NO_STORE_HEADERS, status: 502 },
        );
    }
}
