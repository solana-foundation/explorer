import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TokenExtension } from '../../validators/accounts/token-extension';
import { getCurrentTokenScaledUiAmountMultiplier } from '../token-extension';

const NOW_SECONDS = 1711486400; // March 27, 2024 00:00:00 UTC

describe('getCurrentTokenScaledUiAmountMultiplier', () => {
    beforeEach(() => {
        vi.setSystemTime(NOW_SECONDS * 1000);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it.each<{ description: string; extensions: TokenExtension[] | undefined }>([
        { description: 'no extensions are provided', extensions: undefined },
        { description: 'extensions array is empty', extensions: [] },
        {
            description: 'extensions do not include scaledUiAmountConfig',
            extensions: [{ extension: 'transferFeeConfig', state: {} }],
        },
    ])('should return no multiplier when $description', ({ extensions }) => {
        expect(getCurrentTokenScaledUiAmountMultiplier(extensions)).toBeUndefined();
    });

    it.each([
        { expected: '1.5', moment: 'before', offsetSeconds: 3600 },
        { expected: '2', moment: 'after', offsetSeconds: -3600 },
        { expected: '2', moment: 'at', offsetSeconds: 0 },
    ])(
        'should return multiplier $expected when current time is $moment effective timestamp',
        ({ expected, offsetSeconds }) => {
            expect(getCurrentTokenScaledUiAmountMultiplier(scaledUiAmountExtensions('1.5', '2', offsetSeconds))).toBe(
                expected,
            );
        },
    );

    it('should return no multiplier when the current multiplier is 1', () => {
        expect(getCurrentTokenScaledUiAmountMultiplier(scaledUiAmountExtensions('2', '1', 0))).toBeUndefined();
    });
});

function scaledUiAmountExtensions(multiplier: string, newMultiplier: string, offsetSeconds: number): TokenExtension[] {
    return [
        {
            extension: 'scaledUiAmountConfig',
            state: { multiplier, newMultiplier, newMultiplierEffectiveTimestamp: NOW_SECONDS + offsetSeconds },
        },
    ];
}
