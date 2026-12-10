import { describe, expect, it } from 'vitest';

import { verifyMerkleProof } from '../verify-merkle-proof';

const RIGHTMOST_PATH_PROOF = {
    leaf: '7Kexdm1TsLrLCyg6PqQmgaZvohhW1Sfxst6WDGJpAcFD',
    leafIndex: 4,
    proof: [
        '11111111111111111111111111111111',
        'Cf5tmmFZ4D31tviuJezHdFLf5WF7yFvzfxNyftKsqTwr',
        '4hzCzw7BZ3g69Yy2gnrjveP5AknrUc3oz5RbQAFdkyT9',
    ],
    root: '6d9djPUDEKsqn3niGPXnEsYq7PoVVJeZCUne2HZn6FfG',
};

describe('verifyMerkleProof', () => {
    it('should accept the rightmost path of a mainnet tree as a proof of its root', () => {
        expect(verifyMerkleProof(RIGHTMOST_PATH_PROOF)).toBe(true);
    });

    it('should reject a proof checked against the wrong leaf index', () => {
        expect(verifyMerkleProof({ ...RIGHTMOST_PATH_PROOF, leafIndex: 5 })).toBe(false);
    });

    it('should reject a leaf index outside the tree', () => {
        expect(verifyMerkleProof({ ...RIGHTMOST_PATH_PROOF, leafIndex: 12 })).toBe(false);
    });
});
