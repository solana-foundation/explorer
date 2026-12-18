import { type ConnectableUrl, getRpc, useCluster } from '@entities/cluster/@x/feature-gate';
import type { Address } from '@solana/kit';
import { ClusterStatus } from '@utils/cluster';
import useSWRImmutable from 'swr/immutable';

import { Logger } from '@/app/shared/lib/logger';

import { type FeatureActivationSlot, fetchFeatureActivationSlot } from '../api/fetch-feature-activation-slot';
import { readCachedActivationSlot, writeCachedActivationSlot } from '../lib/activation-slot-cache';

/**
 * The `activated_at` slot of `feature` on the active cluster, null when the cluster has not activated it.
 * Undefined until the read succeeds, so a failed read looks the same as a pending one — the size limit is
 * non-essential enrichment, so the UI omits it rather than surfacing an error; `onError` reports the failure
 * to Sentry so a permanently broken read stays visible to operators.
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
            readActivationSlot(endpoint, feature),
        {
            errorRetryCount: 3,
            onError: cause =>
                Logger.warn('[feature-gate] Failed to read the feature account', {
                    sentry: 'always',
                    sentryExtras: { cause, feature },
                }),
        },
    );

    return data;
}

/** Serves a persisted answer when one is fresh, otherwise reads the account and persists the result. */
async function readActivationSlot(endpoint: ConnectableUrl, feature: Address): Promise<FeatureActivationSlot> {
    const cached = readCachedActivationSlot(endpoint, feature);
    if (cached !== undefined) return cached;
    const slot = await fetchFeatureActivationSlot(getRpc(endpoint), feature);
    writeCachedActivationSlot(endpoint, feature, slot);
    return slot;
}
