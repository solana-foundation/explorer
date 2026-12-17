import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';

import { ML_DSA_44_PUBLIC_KEY_BYTES, ML_DSA_44_SIGNATURE_BYTES } from './constants.js';

/**
 * ML-DSA.Verify of FIPS 204, pure variant. SIMD-0759 passes the 32-byte typed signer address as `context`.
 * False, not an error, for a public key or signature of the wrong length.
 */
export function verifyMlDsa44({
    context,
    message,
    publicKey,
    signature,
}: {
    context: Uint8Array;
    message: Uint8Array;
    publicKey: Uint8Array;
    signature: Uint8Array;
}): boolean {
    if (!hasMlDsa44Lengths(publicKey, signature)) return false;
    return ml_dsa44.verify(signature, message, publicKey, { context });
}

function hasMlDsa44Lengths(publicKey: Uint8Array, signature: Uint8Array): boolean {
    return publicKey.length === ML_DSA_44_PUBLIC_KEY_BYTES && signature.length === ML_DSA_44_SIGNATURE_BYTES;
}
