import 'client-only';

// Off `index.ts`, which imports `feature-gates.json`: a consumer of this barrel does not load the registry.
export { isFeatureActiveAtSlot } from './lib/is-feature-active-at-slot';
export { useFeatureActivationSlot } from './model/use-feature-activation-slot';
