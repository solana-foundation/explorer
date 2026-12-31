import { DEVNET_URL, MAINNET_BETA_URL, TESTNET_URL } from '@entities/cluster/server';
import { array, enums, is, literal, number, object, optional, string, union, unknown } from 'superstruct';

import { UPSTREAM_TIMEOUT_MS } from '@/app/shared/lib/timeouts';

const endpoints = new Map([
    ['mainnet-beta', MAINNET_BETA_URL],
    ['testnet', TESTNET_URL],
    ['devnet', DEVNET_URL],
]);
const read = object({
    id: union([string(), number()]),
    jsonrpc: literal('2.0'),
    method: enums([
        'getAccountInfo',
        'getAgGenesisCert',
        'getBalance',
        'getBlock',
        'getBlocks',
        'getBlockTime',
        'getEpochInfo',
        'getEpochSchedule',
        'getFirstAvailableBlock',
        'getGenesisHash',
        'getInflationReward',
        'getLatestBlockhash',
        'getMultipleAccounts',
        'getProgramAccounts',
        'getRecentPerformanceSamples',
        'getSignatureStatuses',
        'getSignaturesForAddress',
        'getSlot',
        'getSlotLeaders',
        'getSupply',
        'getTokenAccountsByOwner',
        'getTokenSupply',
        'getTransaction',
        'getTransactionCount',
        'getVersion',
        'getVoteAccounts',
        'simulateTransaction',
    ]),
    params: optional(array(unknown())),
});

export async function POST(request: Request) {
    const endpoint = endpoints.get(new URL(request.url).searchParams.get('cluster') ?? '');
    if (!endpoint || !request.headers.get('content-type')?.startsWith('application/json'))
        return new Response(undefined, { status: 400 });
    const body = await request.text();
    if (body.length > 16384) return new Response(undefined, { status: 413 });
    let payload: unknown;
    try {
        payload = JSON.parse(body);
    } catch {
        return new Response(undefined, { status: 400 });
    }
    if (!is(payload, read)) return new Response(undefined, { status: 400 });
    try {
        const result = await fetch(endpoint, {
            body: JSON.stringify(payload),
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)]),
        });
        // Preserve the full precision of RPC integers for the Solana client.
        return new Response(result.body, {
            headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' },
            status: result.status,
        });
    } catch {
        return new Response(undefined, { status: 502 });
    }
}
