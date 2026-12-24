import { is } from 'superstruct';
import { describe, expect, it } from 'vitest';

import { SignatureFromString } from '../signature.js';
import { gen } from './gen.js';

const SIGNATURE = '5DUyKAoiJK1teBs1d3UGX2W1q3TdoUndiV2s5SEoTmdDbKdQ3C3QDT2g4UKEubUpG7foypAmZoXPXKdooPrWnhoB';

describe('SignatureFromString', () => {
    it('should accept a base58 signature', () => {
        expect(is(SIGNATURE, SignatureFromString)).toBe(true);
    });

    it.each([
        ['a value that is not a string', 123],
        ['a base58 value of another length', '11111111111111111111111111111111'],
        ['a character outside the base58 alphabet', `${SIGNATURE.slice(0, -1)}l`],
        ['a v2 transaction ID in hex', gen.transactionId(1)],
    ])('should reject %s without a throw', (_name, value) => {
        expect(is(value, SignatureFromString)).toBe(false);
    });
});
