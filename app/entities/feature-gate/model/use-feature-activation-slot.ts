import 'client-only';

import { type ConnectableUrl, shouldUseDirectRpc, useCluster } from '@entities/cluster/@x/feature-gate';
import type { Address } from '@solana/kit';
import type { Cluster } from '@utils/cluster';
import useSWR from 'swr';

import {
    fetchActivationSlotFromRoute,
    fetchActivationSlotFromRpc,
    isRetryableActivationSlotError,
} from '../api/fetch-activation-slot';
import type { FeatureActivationSlot } from '../api/fetch-feature-activation-slot';

// Capped, because an endpoint that has failed this often will not answer on the next try either.
export const ERROR_RETRY_COUNT = 3;

/**
 * The `activated_at` slot of `feature` on the active cluster, null when the cluster has not activated it,
 * or undefined until a read lands — and after a failed one, which a caller treats like pending.
 *
 * `enabled: false` defers the read, for a caller that already knows it will not use the slot.
 *
 * A known cluster reads through `/api/feature-activation-slot`, so one upstream read behind the CDN serves
 * every visitor; a custom or local endpoint reads directly, because the server cannot reach it. On the shared
 * path the route reports its own upstream failures, and the fetcher reports the two only it can see — a
 * refusal of its fixed request, and a body it cannot read — so operators see a persistent break without the
 * visitor's own node being reported here.
 */
export function useFeatureActivationSlot(
    feature: Address,
    { enabled }: { enabled: boolean },
): FeatureActivationSlot | undefined {
    const { cluster, connectableUrl } = useCluster();

    const direct = connectableUrl !== undefined && shouldUseDirectRpc(cluster, connectableUrl);

    // A falsy key waits, which is what an unsettled custom URL should do. The endpoint belongs in the key
    // because a known cluster can still point at a local validator. An activation moves only at an epoch
    // boundary, so no interval refresh is needed — a cheap revalidate behind the CDN keeps the rest honest.
    const { data } = useSWR(
        enabled && connectableUrl && (['feature-activation-slot', cluster, connectableUrl, feature] as const),
        ([, keyCluster, endpoint, keyFeature]: readonly [
            'feature-activation-slot',
            Cluster,
            ConnectableUrl,
            Address,
        ]) =>
            shouldUseDirectRpc(keyCluster, endpoint)
                ? fetchActivationSlotFromRpc(endpoint, keyFeature)
                : fetchActivationSlotFromRoute(keyCluster, keyFeature),
        {
            errorRetryCount: ERROR_RETRY_COUNT,
            // Refreshing costs nothing behind the cache. A visitor's own node answers every time, and an
            // activation it already holds does not move.
            revalidateIfStale: !direct,
            revalidateOnFocus: !direct,
            revalidateOnReconnect: !direct,
            // Never at the visitor's own node, and elsewhere only what could answer differently: a refusal
            // repeats, and every repeat would report it again.
            shouldRetryOnError: direct ? false : isRetryableActivationSlotError,
        },
    );

    return data;
}
