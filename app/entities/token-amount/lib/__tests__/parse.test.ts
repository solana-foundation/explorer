import { describe, expect, it } from 'vitest';

import { parseTokenAmount } from '../parse';

describe('parseTokenAmount', () => {
    it('should keep every digit of a u64 amount string', () => {
        expect(parseTokenAmount('18446744073709551615', 9)).toEqual({ amount: 18446744073709551615n, decimals: 9 });
    });

    it('should accept an integer amount sent as a JSON number', () => {
        expect(parseTokenAmount(123450000000, 8)).toEqual({ amount: 123450000000n, decimals: 8 });
    });

    it.each<[string | number, number]>([
        ['0x10', 6],
        [-1, 6],
        [JSON.parse('18446744073709551615'), 9],
        ['1', -1],
    ])('should throw on the malformed amount %o with decimals %o', (amount, decimals) => {
        expect(() => parseTokenAmount(amount, decimals)).toThrow();
    });
});
