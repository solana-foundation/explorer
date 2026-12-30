'use client';

import { getRpc, type SolanaRpc } from '@shared/lib/rpc';

import { useCluster } from './use-cluster';

// The rpc client for the active cluster, with the default provider. Stable per URL (see getRpc), so it is
// safe to use directly in hook dependency arrays. A method with a provider rule needs `getRpc(target)`.
export function useSolanaRpc(): SolanaRpc {
    const { url } = useCluster();
    return getRpc(url);
}
