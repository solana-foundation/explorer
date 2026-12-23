import { describe, expect, it } from 'vitest';

import { isFeatureActiveNow } from '../is-feature-active-now';

describe('isFeatureActiveNow', () => {
    it.each([
        [false, 'a feature with no activation slot', null],
        [true, 'an activated feature', 447_120_000n],
        [true, 'a feature activated at genesis', 0n],
    ] as const)('should return %s for %s', (expected, _case, activationSlot) => {
        expect(isFeatureActiveNow(activationSlot)).toBe(expected);
    });
});
