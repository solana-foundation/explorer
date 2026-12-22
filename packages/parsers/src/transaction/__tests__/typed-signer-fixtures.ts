import { sha256 } from '@noble/hashes/sha256';
import { concatBytes, utf8ToBytes } from '@noble/hashes/utils';
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
import { type Address, address } from '@solana/kit';

import { SIGNATURE_SCHEME } from '../constants.js';
import type { TypedSignature } from '../types.js';

/** Seed bytes 0 to 31, the Rust reference seed-to-address vector of solana-web3.js#4135 at 6bc97da. */
const REFERENCE_SEED = Uint8Array.from({ length: 32 }, (_, index) => index);
export const REFERENCE_BUMP = 253;
export const REFERENCE_SIGNER_ADDRESS: Address = address('ANs5WiVVQwFjf89gEkMyDbSHCfKm2UznpRjMCkhfaRGz');
/** Bump 252 derives an off-curve address below the canonical bump 253. */
export const NON_CANONICAL_BUMP = 252;
export const NON_CANONICAL_SIGNER_ADDRESS: Address = address('6KkxW1JyN34T9u4ZrGdKzy9WcGy3RbMRJtpPTjAobjrh');
/** Bump 254 derives an address on the Ed25519 curve. */
export const ON_CURVE_BUMP = 254;

/** An ML-DSA-44 entry of the reference key at `bump`. The signature is zeros: address derivation does not read it. */
export function referenceKeyMlDsa44Entry(bump: number): Extract<TypedSignature, { scheme: 'ml-dsa-44' }> {
    const { publicKey } = ml_dsa44.keygen(deriveKeygenSeed(REFERENCE_SEED));
    return { bump, mlDsaPublicKey: publicKey, scheme: SIGNATURE_SCHEME.mlDsa44, signature: new Uint8Array(2420) };
}

/** The key derivation of solana-web3.js#4135: keygen over sha256 of a domain prefix and the seed. */
function deriveKeygenSeed(seed: Uint8Array): Uint8Array {
    return sha256(concatBytes(utf8ToBytes('solana-ml-dsa-44-key-derive-v1'), seed));
}
