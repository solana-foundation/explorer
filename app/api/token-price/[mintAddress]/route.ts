import { getOwn } from '@shared/lib/object';
import { PublicKey } from '@solana/web3.js';
import { NextResponse } from 'next/server';
import { is, number, object, optional, record, refine, string, type, unknown } from 'superstruct';

import { isRetryableFetchError } from '@/app/shared/lib/errors';
import { ERROR_CACHE_HEADERS } from '@/app/shared/lib/http-utils';
import { Logger } from '@/app/shared/lib/logger';

import { CACHE_HEADERS, JUPITER_PRICE_ENDPOINT, NO_STORE_HEADERS } from './config';

const JupiterPriceTokenSchema = type({
    usdPrice: optional(refine(number(), 'positive', value => value > 0)),
});

const JupiterNoPriceSchema = refine(object({}), 'not an array', value => !Array.isArray(value));

const JupiterPriceResponseSchema = record(string(), unknown());

const JUPITER_API_KEY = process.env.JUPITER_API_KEY;

type Params = {
    params: Promise<{
        mintAddress: string;
    }>;
};

export async function GET(_request: Request, props: Params) {
    const { mintAddress } = await props.params;

    try {
        new PublicKey(mintAddress);
    } catch {
        return NextResponse.json({ error: 'Invalid mint address' }, { status: 400 });
    }

    if (!JUPITER_API_KEY) {
        return NextResponse.json({ error: 'Jupiter API is misconfigured' }, { headers: NO_STORE_HEADERS, status: 500 });
    }

    try {
        const response = await fetch(`${JUPITER_PRICE_ENDPOINT}?ids=${mintAddress}`, {
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': JUPITER_API_KEY,
            },
        });

        if (!response.ok) {
            if (response.status === 404) {
                Logger.debug('[api:jupiter-price] Token not found', { mintAddress });
            } else if (response.status === 429) {
                Logger.warn('Jupiter price API rate limit exceeded', { sentry: true });
            } else {
                Logger.error(new Error(`Jupiter price API error: ${response.status}`), { sentry: true });
            }
            return NextResponse.json(
                { error: 'Failed to fetch price data' },
                { headers: NO_STORE_HEADERS, status: response.status === 429 ? 429 : 502 },
            );
        }

        const data: unknown = await response.json();

        if (is(data, JupiterNoPriceSchema)) {
            return NextResponse.json({ price: null }, { headers: CACHE_HEADERS });
        }

        const token = is(data, JupiterPriceResponseSchema) ? getOwn(data, mintAddress) : undefined;

        if (!is(token, JupiterPriceTokenSchema)) {
            const err = new Error(`Jupiter price API returned unexpected schema for ${mintAddress}`);
            Logger.error(err, { sentry: true });
            return NextResponse.json({ price: null }, { headers: NO_STORE_HEADERS });
        }

        if (token.usdPrice === undefined) {
            return NextResponse.json({ price: null }, { headers: CACHE_HEADERS });
        }

        return NextResponse.json({ price: token.usdPrice }, { headers: CACHE_HEADERS });
    } catch (error) {
        if (isRetryableFetchError(error)) {
            Logger.warn('[api:jupiter-price] Upstream connection failed', {
                sentry: true,
                sentryExtras: { mintAddress },
            });
            return NextResponse.json(
                { error: 'Upstream connection failed' },
                { headers: ERROR_CACHE_HEADERS, status: 502 },
            );
        }
        Logger.panic(new Error('Jupiter price API error', { cause: error }));
        return NextResponse.json({ error: 'Failed to fetch price data' }, { headers: NO_STORE_HEADERS, status: 500 });
    }
}
