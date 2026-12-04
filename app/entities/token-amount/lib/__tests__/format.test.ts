import { describe, expect, it } from 'vitest';

import { formatTokenAmount, formatUiAmount } from '../format';

describe('formatTokenAmount', () => {
    it('should group thousands and drop trailing zeros', () => {
        expect(formatTokenAmount({ amount: 1_234_500_000n, decimals: 6 })).toBe('1,234.5');
    });

    it('should print an amount below 1e-6 as a decimal', () => {
        expect(formatTokenAmount({ amount: 1n, decimals: 9 })).toBe('0.000000001');
    });

    it('should keep every digit of an amount above 2^53', () => {
        expect(formatTokenAmount({ amount: 18_446_744_073_709_551_615n, decimals: 9 })).toBe(
            '18,446,744,073.709551615',
        );
    });
});

describe('formatUiAmount', () => {
    it('should print a number that JavaScript writes in exponent form as a decimal', () => {
        expect(formatUiAmount(5e-8)).toBe('0.00000005');
    });
});
