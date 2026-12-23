import type { FeatureActivationSlot } from '../api/fetch-feature-activation-slot';

/** Mirrors Agave `compute_active_feature_set`: a bank at `slot >= activated_at` runs with the feature. */
export function isFeatureActiveAtSlot(activationSlot: FeatureActivationSlot, slot: bigint): boolean {
    return activationSlot !== null && slot >= activationSlot;
}
