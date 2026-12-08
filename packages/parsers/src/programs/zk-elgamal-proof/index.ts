import { type Address, address } from '@solana/kit';

export const ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS: Address = address('ZkE1Gama1Proof11111111111111111111111111111');

export function isZkElGamalProofProgram(programAddress: string): boolean {
    return programAddress === ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS;
}
