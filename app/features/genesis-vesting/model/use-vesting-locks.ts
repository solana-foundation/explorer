import 'client-only';

import { useCluster } from '@providers/cluster';
import { address } from '@solana/kit';
import useSWR from 'swr';

import { fetchVestingLocks } from '../api/fetch-vesting-locks';
import { isGenesisCluster } from '../lib/clusters';
import { useGenesisIdl } from './use-genesis-idl';

type HookOptions = {
    /**
     * Refetch when a component mounts with cached locks. The Vesting page sets it, so a lock claimed, paused or
     * cancelled since the last visit shows its new state. The tab-visibility check runs on every mint page and
     * keeps the session cache; it shares the key, so each page refetch updates it too.
     */
    revalidateIfStale?: boolean;
};

/**
 * The decoded vesting locks of a mint. The lookup waits for the Genesis IDL and is not sent when the cluster has
 * none or the IDL failed to load; `idl` says which of those holds and carries the IDL's retry.
 */
export function useVestingLocks(mint: string | undefined, options?: HookOptions) {
    const { cluster, url } = useCluster();
    const genesisIdl = useGenesisIdl();
    const idl = genesisIdl.status === 'loaded' ? genesisIdl.idl : undefined;

    const locks = useSWR(
        // The key names the cluster URL and the IDL is that cluster's, so the IDL need not be part of it.
        mint !== undefined && isGenesisCluster(cluster) && idl
            ? (['genesis-vesting-locks', mint, url] as const)
            : undefined,
        ([_prefix, mintAddress, rpcUrl]) =>
            idl ? fetchVestingLocks(rpcUrl, address(mintAddress), idl) : Promise.resolve([]),
        // Locks change only through transactions, so focus and reconnect do not refetch them.
        {
            revalidateIfStale: options?.revalidateIfStale ?? false,
            revalidateOnFocus: false,
            revalidateOnReconnect: false,
        },
    );
    return { ...locks, idl: genesisIdl };
}
