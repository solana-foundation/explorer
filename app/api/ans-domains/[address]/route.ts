import { fetchAnsDomains } from '@entities/domain/server';
import { PublicKey } from '@solana/web3.js';
import { NextResponse } from 'next/server';

import { isRetryableFetchError } from '@/app/shared/lib/errors';
import { ERROR_CACHE_HEADERS } from '@/app/shared/lib/http-utils';
import { Logger } from '@/app/shared/lib/logger';

const CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=3600' };

type Params = {
    params: Promise<{
        address: string;
    }>;
};

export async function GET(_request: Request, props: Params) {
    const { address } = await props.params;

    try {
        new PublicKey(address);
    } catch {
        return NextResponse.json({ error: 'Invalid wallet address' }, { status: 400 });
    }

    try {
        const domains = await fetchAnsDomains(address);
        return NextResponse.json({ domains }, { headers: CACHE_HEADERS });
    } catch (error) {
        if (isRetryableFetchError(error)) {
            Logger.warn('[api:ans-domains] Upstream connection failed', { sentry: true, sentryExtras: { address } });
            return NextResponse.json({ domains: [] }, { headers: ERROR_CACHE_HEADERS, status: 502 });
        }
        Logger.panic(new Error('[api:ans-domains] Failed to fetch ANS domains', { cause: error }), {
            sentryExtras: { address },
        });
        return NextResponse.json({ domains: [] }, { headers: { 'Cache-Control': 'no-store' }, status: 500 });
    }
}
