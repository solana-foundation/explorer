import { describe, expect, it } from 'vitest';

import { deriveTypedSignerAddress } from '../typed-signer-address.js';
import {
    NON_CANONICAL_BUMP,
    NON_CANONICAL_SIGNER_ADDRESS,
    ON_CURVE_BUMP,
    REFERENCE_BUMP,
    REFERENCE_SIGNER_ADDRESS,
    referenceKeyMlDsa44Entry,
} from './typed-signer-fixtures.js';

describe('deriveTypedSignerAddress', () => {
    it('should derive the reference signer address for bump 253', () => {
        expect(deriveTypedSignerAddress(referenceKeyMlDsa44Entry(REFERENCE_BUMP))).toBe(REFERENCE_SIGNER_ADDRESS);
    });

    it('should derive an off-curve address for the non-canonical bump 252', () => {
        expect(deriveTypedSignerAddress(referenceKeyMlDsa44Entry(NON_CANONICAL_BUMP))).toBe(
            NON_CANONICAL_SIGNER_ADDRESS,
        );
    });

    it.each([ON_CURVE_BUMP, 255])('should return undefined for bump %s, which derives an on-curve address', bump => {
        expect(deriveTypedSignerAddress(referenceKeyMlDsa44Entry(bump))).toBeUndefined();
    });

    it.each([256, -1, 1.5])('should return undefined for bump %s, which is not a byte', bump => {
        expect(deriveTypedSignerAddress(referenceKeyMlDsa44Entry(bump))).toBeUndefined();
    });
});
