// Lives in the app, not in @explorer/parsers/transaction, so that subpath does not import @explorer/parsers/ml-dsa-44.
// The app loads that verifier on demand through loadMlDsa44, which keeps it out of the inspector's First Load JS.
import {
    deriveTypedSignerAddress,
    isEd25519Signature,
    type SIGNATURE_SCHEME,
    type TypedSignature,
} from '@explorer/parsers/transaction';
import {
    type Address,
    getAddressEncoder,
    getBase58Encoder,
    getPublicKeyFromAddress,
    isSolanaError,
    type Signature,
    signatureBytes,
    SOLANA_ERROR__KEYS__INVALID_SIGNATURE_BYTE_LENGTH,
    verifySignature,
} from '@solana/kit';

import { loadMlDsa44 } from './load-ml-dsa-44';

/** One signer's result, in the order SIMD-0759 sigverify checks: signer address, then signature. */
export type TypedSignatureVerification = 'valid' | 'invalid-signature' | 'signer-address-mismatch' | 'unverifiable';

type MlDsa44Signature = Extract<TypedSignature, { scheme: typeof SIGNATURE_SCHEME.mlDsa44 }>;

const ADDRESS_ENCODER = getAddressEncoder();
const BASE58_ENCODER = getBase58Encoder();

/**
 * Checks a typed signature as SIMD-0759 sigverify does. For v2, `signedMessage` keeps byte 0x82.
 * Rejects with MlDsa44LoadError when the ML-DSA chunk fails to load.
 */
export async function verifyTypedSignature({
    signedMessage,
    signature,
    signerAddress,
}: {
    signedMessage: Uint8Array;
    signature: TypedSignature;
    signerAddress: Address;
}): Promise<TypedSignatureVerification> {
    if (isEd25519Signature(signature)) {
        return verifyEd25519Signature({ signature: signature.signature, signedMessage, signerAddress });
    }
    return verifyMlDsa44Signature({ signature, signedMessage, signerAddress });
}

async function verifyEd25519Signature({
    signature,
    signedMessage,
    signerAddress,
}: {
    signature: Signature;
    signedMessage: Uint8Array;
    signerAddress: Address;
}): Promise<TypedSignatureVerification> {
    try {
        const publicKey = await getPublicKeyFromAddress(signerAddress);
        const rawSignature = signatureBytes(new Uint8Array(BASE58_ENCODER.encode(signature)));
        return (await verifySignature(publicKey, rawSignature, signedMessage)) ? 'valid' : 'invalid-signature';
    } catch (error) {
        return isSolanaError(error, SOLANA_ERROR__KEYS__INVALID_SIGNATURE_BYTE_LENGTH)
            ? 'invalid-signature'
            : 'unverifiable';
    }
}

/** The address check runs first, so a mismatched signer never loads the ML-DSA chunk. */
async function verifyMlDsa44Signature({
    signature,
    signedMessage,
    signerAddress,
}: {
    signature: MlDsa44Signature;
    signedMessage: Uint8Array;
    signerAddress: Address;
}): Promise<TypedSignatureVerification> {
    if (!isDerivedSignerAddress(signerAddress, signature)) return 'signer-address-mismatch';

    const verifyMlDsa44 = await loadMlDsa44();
    const isValid = verifyMlDsa44({
        context: new Uint8Array(ADDRESS_ENCODER.encode(signerAddress)),
        message: signedMessage,
        publicKey: signature.mlDsaPublicKey,
        signature: signature.signature,
    });
    return isValid ? 'valid' : 'invalid-signature';
}

function isDerivedSignerAddress(signerAddress: Address, signature: MlDsa44Signature): boolean {
    return deriveTypedSignerAddress(signature) === signerAddress;
}
