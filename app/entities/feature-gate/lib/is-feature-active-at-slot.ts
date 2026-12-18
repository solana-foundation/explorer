/**
 * Mirrors Agave `compute_active_feature_set`: a bank at `slot >= activated_at` runs with the feature.
 * Without `slot`, reports whether the feature is active now.
 */
export function isFeatureActiveAtSlot(activationSlot: bigint | null, slot?: bigint): boolean {
    if (activationSlot === null) return false;
    return slot === undefined || slot >= activationSlot;
}
