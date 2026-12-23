import 'client-only';

// Separate from `index.ts`, which imports `feature-gates.json`, so consumers of this barrel do not load the registry.
export { fetchFeatureActivationSlot } from './api/fetch-feature-activation-slot';
export { isFeatureActiveAtSlot } from './lib/is-feature-active-at-slot';
export { isFeatureActiveNow } from './lib/is-feature-active-now';
export { useFeatureActivationSlot } from './model/use-feature-activation-slot';
