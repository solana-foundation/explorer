import { describe, expect, it } from 'vitest';

import { toUiAmount, toUiDelta } from '../to-ui-amount';

describe('toUiAmount', () => {
    it('should truncate a scaled amount to the decimals of the mint', () => {
        const uiAmount = toUiAmount({ amount: 23532095161n, decimals: 8, multiplier: '1.007474126658766' });

        expect(uiAmount.toFixed()).toBe('237.0797702');
    });

    it('should multiply as an f64, not as an exact decimal', () => {
        const uiAmount = toUiAmount({ amount: 6047425270080n, decimals: 8, multiplier: '1.007474126658766' });

        expect(uiAmount.toFixed()).toBe('60926.24492507');
    });

    it('should keep every digit of a scaled amount above 2^53', () => {
        const uiAmount = toUiAmount({ amount: 1000000000000000128n, decimals: 9, multiplier: '2' });

        expect(uiAmount.toFixed()).toBe('2000000000.000000256');
    });

    it('should return an infinite amount when the f64 product overflows', () => {
        const uiAmount = toUiAmount({ amount: 18446744073709551615n, decimals: 6, multiplier: '1e300' });

        expect(uiAmount.toFixed()).toBe('Infinity');
    });

    it('should keep every digit of an amount above 2^53 that has no multiplier', () => {
        const uiAmount = toUiAmount({ amount: 18446744073709551615n, decimals: 9 });

        expect(uiAmount.toFixed()).toBe('18446744073.709551615');
    });
});

describe('toUiDelta', () => {
    it('should scale each balance before it subtracts, as the RPC scales each balance', () => {
        const delta = toUiDelta({
            decimals: 8,
            multiplier: '1.007474126658766',
            postAmount: 200000000000n,
            preAmount: 500000000000n,
        });

        expect(delta.toFixed()).toBe('-3022.42237998');
    });
});
