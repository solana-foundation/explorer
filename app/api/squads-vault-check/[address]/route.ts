import { fetchSquadsVaultCheck, type SquadsVaultCheckResult } from '@entities/squads-multisig/server';
import { CACHE_HEADERS, NO_STORE_HEADERS } from '@shared/lib/http-utils';
import { Logger } from '@shared/lib/logger';
import { type Address, isAddress } from '@solana/kit';
import { NextResponse } from 'next/server';

const VAULT_CACHE_MAX_AGE = 24 * 60 * 60; // 24h
const FAILED_VAULT_CHECK_CACHE_MAX_AGE = 60 * 60; // 1h
const VAULT_CHECK_ERROR_CACHE_MAX_AGE = 2 * 60 * 60; // 2h

const VAULT_CACHE_HEADERS = {
    'Cache-Control': `public, max-age=${VAULT_CACHE_MAX_AGE}, s-maxage=${VAULT_CACHE_MAX_AGE}, stale-while-revalidate=3600`,
};

const FAILED_VAULT_CHECK_CACHE_HEADERS = {
    'Cache-Control': `public, max-age=${FAILED_VAULT_CHECK_CACHE_MAX_AGE}, s-maxage=${FAILED_VAULT_CHECK_CACHE_MAX_AGE}`,
};

const VAULT_CHECK_ERROR_CACHE_HEADERS = {
    'Cache-Control': `public, max-age=${VAULT_CHECK_ERROR_CACHE_MAX_AGE}, s-maxage=${VAULT_CHECK_ERROR_CACHE_MAX_AGE}`,
};

// 200, not 5xx: the CDN does not cache a 5xx, and its cache spares the Squads API.
// `null` because JSON drops `undefined`, and `false` means "not a vault".
// eslint-disable-next-line unicorn/no-null
const UNKNOWN_RESULT = { isSquad: null };

type Params = {
    params: Promise<{
        address: string;
    }>;
};

export async function GET(_request: Request, props: Params) {
    const { address } = await props.params;

    if (!isAddress(address)) {
        return NextResponse.json({ error: 'Invalid address' }, { headers: NO_STORE_HEADERS, status: 400 });
    }

    const result = await fetchSquadsVaultCheck(address);
    return toRouteResponse(address, result);
}

function toRouteResponse(address: Address, result: SquadsVaultCheckResult): NextResponse {
    switch (result.kind) {
        case 'vault':
            return NextResponse.json(
                { isSquad: true, multisig: result.multisig, version: result.version },
                { headers: VAULT_CACHE_HEADERS },
            );
        case 'not-vault':
            return NextResponse.json({ isSquad: false }, { headers: CACHE_HEADERS });
        case 'failed':
            Logger.warn(
                `[api:squads-vault-check] ${failureMessage(result)}`,
                'error' in result ? { address, error: result.error } : { address },
            );
            return NextResponse.json(UNKNOWN_RESULT, {
                headers:
                    result.reason === 'upstream-error'
                        ? VAULT_CHECK_ERROR_CACHE_HEADERS
                        : FAILED_VAULT_CHECK_CACHE_HEADERS,
            });
        case 'invalid-response':
            Logger.error(new Error('[api:squads-vault-check] Invalid response schema'), {
                sentry: true,
                sentryExtras: { address },
            });
            return NextResponse.json(UNKNOWN_RESULT, { headers: FAILED_VAULT_CHECK_CACHE_HEADERS });
    }
}

function failureMessage(result: Extract<SquadsVaultCheckResult, { kind: 'failed' }>): string {
    switch (result.reason) {
        case 'upstream-status':
            return `Upstream returned ${result.status}`;
        case 'upstream-error':
            return 'Upstream answered with an error body';
        case 'malformed-body':
            return 'Upstream answered with a non-JSON body';
        case 'timeout':
            return 'Upstream request timed out';
        case 'unreachable':
            return 'Upstream connection failed';
    }
}
