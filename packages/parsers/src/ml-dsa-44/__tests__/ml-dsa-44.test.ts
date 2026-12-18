import { hexToBytes } from '@noble/hashes/utils';
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
import { describe, expect, it } from 'vitest';

import { ML_DSA_44_PUBLIC_KEY_BYTES, ML_DSA_44_SIGNATURE_BYTES } from '../constants.js';
import { verifyMlDsa44 } from '../index.js';
import { ACVP_ML_DSA_44_CASES } from './acvp-ml-dsa-44.js';

function acvpCase(tcId: number) {
    const found = ACVP_ML_DSA_44_CASES.find(entry => entry.tcId === tcId);
    if (!found) throw new Error(`ACVP case ${tcId} is missing from the fixture`);
    return {
        context: hexToBytes(found.context),
        message: hexToBytes(found.message),
        publicKey: hexToBytes(found.pk),
        signature: hexToBytes(found.signature),
        testPassed: found.testPassed,
    };
}

describe('verifyMlDsa44', () => {
    it('should verify the ACVP sigGen ML-DSA-44 vector with an empty context', () => {
        const { context, message, publicKey, signature, testPassed } = acvpCase(8);

        expect(testPassed).toBe(true);
        expect(verifyMlDsa44({ context, message, publicKey, signature })).toBe(true);
    });

    it('should verify the ACVP sigVer ML-DSA-44 vector with a 243-byte context', () => {
        const { context, message, publicKey, signature, testPassed } = acvpCase(1);

        expect(testPassed).toBe(true);
        expect(verifyMlDsa44({ context, message, publicKey, signature })).toBe(true);
    });

    it('should return false for the ACVP vector with a 243-byte context when the context is empty', () => {
        const { message, publicKey, signature } = acvpCase(1);

        expect(verifyMlDsa44({ context: new Uint8Array(), message, publicKey, signature })).toBe(false);
    });

    it('should reject the ACVP sigVer ML-DSA-44 vector with a modified commitment', () => {
        const { context, message, publicKey, signature, testPassed } = acvpCase(6);

        expect(testPassed).toBe(false);
        expect(verifyMlDsa44({ context, message, publicKey, signature })).toBe(false);
    });

    it('should return false for a signature one byte short', () => {
        const { context, message, publicKey, signature } = acvpCase(8);

        expect(verifyMlDsa44({ context, message, publicKey, signature: signature.subarray(1) })).toBe(false);
    });

    it('should return false for a public key one byte short', () => {
        const { context, message, publicKey, signature } = acvpCase(8);

        expect(verifyMlDsa44({ context, message, publicKey: publicKey.subarray(1), signature })).toBe(false);
    });

    it('should return false for an all-zero signature', () => {
        const { context, message, publicKey } = acvpCase(8);

        expect(verifyMlDsa44({ context, message, publicKey, signature: new Uint8Array(2420) })).toBe(false);
    });
});

describe('ML-DSA-44 sizes', () => {
    it('should equal the public key and signature lengths of noble ml_dsa44', () => {
        expect({ publicKey: ML_DSA_44_PUBLIC_KEY_BYTES, signature: ML_DSA_44_SIGNATURE_BYTES }).toEqual({
            publicKey: ml_dsa44.lengths.publicKey,
            signature: ml_dsa44.lengths.signature,
        });
    });
});
