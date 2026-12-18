import { describe, expect, it } from 'vitest';

import { isFeatureActiveAtSlot } from '../is-feature-active-at-slot';

describe('isFeatureActiveAtSlot', () => {
    it.each([
        [false, 'a feature with no activation slot', null, 100n],
        [false, 'a feature with no activation slot when no slot is given', null, undefined],
        [false, 'a slot before activation', 447_120_000n, 447_119_999n],
        [true, 'the activation slot', 447_120_000n, 447_120_000n],
        [true, 'a slot after activation', 447_120_000n, 447_120_001n],
        [true, 'an activated feature when no slot is given', 447_120_000n, undefined],
        [true, 'a feature activated at genesis', 0n, 0n],
        [true, 'a feature activated at genesis when no slot is given', 0n, undefined],
    ] as const)('should return %s for %s', (expected, _case, activationSlot, slot) => {
        expect(isFeatureActiveAtSlot(activationSlot, slot)).toBe(expected);
    });
});
