import { describe, expect, it } from 'vitest';

import { formatDecimal } from '../decimal.js';

describe('formatDecimal', () => {
    it('should put the sign before the whole part and drop the trailing zeros', () => {
        expect(formatDecimal(-5000n, 9)).toBe('-0.000005');
        expect(formatDecimal(-1_500_000_000n, 9)).toBe('-1.5');
        expect(formatDecimal(1_000_000_000_000_000_001n, 9)).toBe('1000000000.000000001');
        expect(formatDecimal(7n, 0)).toBe('7');
    });
});
