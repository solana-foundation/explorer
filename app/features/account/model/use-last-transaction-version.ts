import { getRpc, useCluster } from '@entities/cluster';
import { formatTransactionVersion } from '@entities/transaction-data';
import { accountRefreshKey } from '@shared/lib/account-refresh-key';
import { sha256Hex } from '@shared/lib/hash';
import { type Address, MAX_SUPPORTED_TRANSACTION_VERSION } from '@solana/kit';
import { enums, is, number, object } from 'superstruct';
import useSWR from 'swr';

const CACHE_MS = 30_000;
const CachedVersion = object({ expiresAt: number(), version: enums(['legacy', 'v0', 'v1', 'None', 'Unavailable']) });

export function useLastTransactionVersion(program: Address) {
    const { connectableUrl } = useCluster();
    const { data, isLoading, error } = useSWR(
        connectableUrl && accountRefreshKey(connectableUrl, program, 'last-transaction-version'),
        ([, url]) => fetchVersion(url, program),
        {
            // A cache hit after a reload must not restart the 30-second window.
            dedupingInterval: 0,
            revalidateOnFocus: false,
            revalidateOnReconnect: false,
            shouldRetryOnError: false,
        },
    );
    if (isLoading) return 'Loading…';
    return error || data === undefined ? 'Unavailable' : data;
}

async function fetchVersion(url: string, program: Address) {
    // Custom RPC URLs can contain credentials.
    const key = `explorer:lastTransactionVersion:${sha256Hex(new TextEncoder().encode(url))}:${program}`;
    try {
        const cached: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null');
        if (is(cached, CachedVersion) && cached.expiresAt > Date.now()) return cached.version;
    } catch {
        // Storage can be blocked or contain malformed data.
    }

    const rpc = getRpc(url);
    const [latest] = await rpc.getSignaturesForAddress(program, { commitment: 'confirmed', limit: 1 }).send();
    const transaction = latest
        ? await rpc
              .getTransaction(latest.signature, {
                  commitment: 'confirmed',
                  encoding: 'base64',
                  maxSupportedTransactionVersion: MAX_SUPPORTED_TRANSACTION_VERSION,
              })
              .send()
        : undefined;
    const version =
        transaction?.version !== undefined
            ? formatTransactionVersion(transaction.version)
            : latest
              ? 'Unavailable'
              : 'None';
    try {
        sessionStorage.setItem(key, JSON.stringify({ expiresAt: Date.now() + CACHE_MS, version }));
    } catch {
        // A storage failure must not hide the RPC result.
    }
    return version;
}
