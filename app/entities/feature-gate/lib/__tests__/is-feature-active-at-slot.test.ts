import { describe, expect, it } from 'vitest';

import { isFeatureActiveAtSlot } from '../is-feature-active-at-slot';

describe('isFeatureActiveAtSlot', () => {
    it.each([
        [false, 'a feature with no activation slot', null, 100n],
        [false, 'a slot before activation', 447_120_000n, 447_119_999n],
        [true, 'the activation slot', 447_120_000n, 447_120_000n],
        [true, 'a slot after activation', 447_120_000n, 447_120_001n],
        [true, 'a feature activated at genesis', 0n, 0n],
    ] as const)('should return %s for %s', (expected, _case, activationSlot, slot) => {
        expect(isFeatureActiveAtSlot(activationSlot, slot)).toBe(expected);
    });
});
