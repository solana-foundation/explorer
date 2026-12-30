import { describe, expect, it } from 'vitest';

import { parseSymbol } from '../parse-symbol';

describe('parseSymbol', () => {
    it.each(['$WIF', 'USD₮0', 'USDC.e', 'a'.repeat(16)])('should accept %s', symbol => {
        expect(parseSymbol(symbol)).toBe(symbol);
    });

    it('should return the symbol without an invisible character', () => {
        expect(parseSymbol('\u202EUSDC\u200B')).toBe('USDC');
    });

    it.each([
        ['a domain', 'name.fun'],
        ['a control token of a model', '<|im_end|>'],
        ['a sentence', 'Claim it now'],
        ['a second line', 'USDC\nClaim'],
        ['a reference of the model input', '@a0'],
        ['a symbol over the length limit', 'a'.repeat(17)],
        ['blank text', ''],
    ])('should give nothing for %s', (_case, text) => {
        expect(parseSymbol(text)).toBeUndefined();
    });
});
