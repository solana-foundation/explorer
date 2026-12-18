import type { ConnectableUrl } from '@entities/cluster/@x/feature-gate';
import type { Address } from '@solana/kit';

import type { FeatureActivationSlot } from '../api/fetch-feature-activation-slot';

// An activated gate never changes, so its slot is cached indefinitely; a not-yet-activated answer expires
// so a cluster that later activates the feature is picked up on the next read rather than staying stale.
const NOT_ACTIVATED_TTL_MS = 60 * 60 * 1000;

type CachedActivationSlot = { readAt: number; slot: string | null };

function cacheKey(endpoint: ConnectableUrl, feature: Address): string {
    return `feature-activation-slot:${endpoint}:${feature}`;
}

/** The persisted activation slot for `feature` on `endpoint`, or undefined when nothing fresh is stored. */
export function readCachedActivationSlot(
    endpoint: ConnectableUrl,
    feature: Address,
): FeatureActivationSlot | undefined {
    try {
        const raw = localStorage.getItem(cacheKey(endpoint, feature));
        if (!raw) return undefined;
        const { readAt, slot } = JSON.parse(raw) as CachedActivationSlot;
        if (typeof slot === 'string') return BigInt(slot);
        return Date.now() - readAt < NOT_ACTIVATED_TTL_MS ? slot : undefined;
    } catch {
        return undefined;
    }
}

/** Persists the activation slot so a reload serves it without a fresh RPC read. */
export function writeCachedActivationSlot(
    endpoint: ConnectableUrl,
    feature: Address,
    slot: FeatureActivationSlot,
): void {
    try {
        const entry: CachedActivationSlot = {
            readAt: Date.now(),
            slot: typeof slot === 'bigint' ? slot.toString() : slot,
        };
        localStorage.setItem(cacheKey(endpoint, feature), JSON.stringify(entry));
    } catch {
        // localStorage can be unavailable (private mode) or full; the in-memory SWR cache still applies.
    }
}
