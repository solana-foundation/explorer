import { describe, expect, it } from 'vitest';

import { abbreviatedNumber } from '../index';

describe('abbreviatedNumber', () => {
    it.each([
        [0, '0'],
        [999, '999'],
        [1_000, '1K'],
        [1_500, '1.5K'],
        [500_000, '500K'],
        [999_499, '999.5K'],
        [1_000_000, '1M'],
        [1_000_000_000, '1B'],
        [1_000_000_000_000, '1T'],
    ])('should format %s as %s', (value, expected) => {
        expect(abbreviatedNumber(value)).toBe(expected);
    });

    it('should carry into the next unit when rounding reaches 1000', () => {
        expect(abbreviatedNumber(999_999)).toBe('1M');
        expect(abbreviatedNumber(999_999_999)).toBe('1B');
        expect(abbreviatedNumber(999_999_999_999)).toBe('1T');
    });

    it('should keep the largest unit even past 1000', () => {
        expect(abbreviatedNumber(1_000_000_000_000_000)).toBe('1000T');
    });

    it('should return undefined for NaN', () => {
        expect(abbreviatedNumber(NaN)).toBeUndefined();
    });
});
