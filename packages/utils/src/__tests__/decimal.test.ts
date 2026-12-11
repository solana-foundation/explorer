import { describe, expect, it } from 'vitest';

import { formatDecimal, subtractDecimalStrings } from '../decimal.js';

describe('formatDecimal', () => {
    it('should put the sign before the whole part and drop the trailing zeros', () => {
        expect(formatDecimal(-5000n, 9)).toBe('-0.000005');
        expect(formatDecimal(-1_500_000_000n, 9)).toBe('-1.5');
        expect(formatDecimal(1_000_000_000_000_000_001n, 9)).toBe('1000000000.000000001');
        expect(formatDecimal(7n, 0)).toBe('7');
    });
});

describe('subtractDecimalStrings', () => {
    it('should subtract without a rounding error', () => {
        expect(subtractDecimalStrings('0.3', '0.1')).toBe('0.2');
        expect(subtractDecimalStrings('18446744073709.551614', '18446744073709.551615')).toBe('-0.000001');
        expect(subtractDecimalStrings('0', '270.363287')).toBe('-270.363287');
    });
});
