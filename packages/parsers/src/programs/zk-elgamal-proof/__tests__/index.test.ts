import { describe, expect, it } from 'vitest';

import { gen } from '../../../__tests__/gen.js';
import { isZkElGamalProofProgram, ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS } from '../index.js';

describe('isZkElGamalProofProgram', () => {
    it('should be true for the ZK ElGamal Proof program', () => {
        expect(isZkElGamalProofProgram(ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS)).toBe(true);
    });

    it('should be false for another program', () => {
        expect(isZkElGamalProofProgram(gen.address(1))).toBe(false);
    });
});
