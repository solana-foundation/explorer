import type { FeatureActivationSlot } from '../api/fetch-feature-activation-slot';

/** The cluster runs with the feature now when the feature account holds an activation slot. */
export function isFeatureActiveNow(activationSlot: FeatureActivationSlot): boolean {
    return activationSlot !== null;
}
