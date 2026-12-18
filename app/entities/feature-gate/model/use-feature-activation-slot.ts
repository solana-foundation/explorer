import { type ConnectableUrl, getRpc, useCluster } from '@entities/cluster/@x/feature-gate';
import type { Address } from '@solana/kit';
import { ClusterStatus } from '@utils/cluster';
import useSWRImmutable from 'swr/immutable';

import { Logger } from '@/app/shared/lib/logger';

import { type FeatureActivationSlot, fetchFeatureActivationSlot } from '../api/fetch-feature-activation-slot';

/**
 * The `activated_at` slot of `feature` on the active cluster, null when the cluster has not activated it.
 * Undefined until the read succeeds, so a failed read looks the same as a pending one.
 */
export function useFeatureActivationSlot(
    feature: Address,
    { enabled }: { enabled: boolean },
): FeatureActivationSlot | undefined {
    const { connectableUrl, status } = useCluster();
    const isConnected = status === ClusterStatus.Connected;

    // A falsy key makes SWR wait: no read before the user settles a custom URL and the cluster connects.
    // A cluster activates features only at an epoch boundary, so a page reload is enough to see a new activation.
    const { data } = useSWRImmutable(
        enabled && isConnected && connectableUrl && (['feature-activation-slot', feature, connectableUrl] as const),
        ([, , endpoint]: readonly ['feature-activation-slot', Address, ConnectableUrl]) =>
            fetchFeatureActivationSlot(getRpc(endpoint), feature),
        {
            errorRetryCount: 3,
            onError: cause => Logger.warn('[feature-gate] Failed to read the feature account', { cause, feature }),
        },
    );

    return data;
}
