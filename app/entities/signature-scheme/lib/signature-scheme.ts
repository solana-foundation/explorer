// TODO(HOO-3218): move to @explorer/parsers/transaction once SIMD-0759 stabilises.
import { isMlDsa44Signature, SIGNATURE_SCHEME, type TypedSignature } from '@explorer/parsers/transaction';
import { sha256Hex } from '@shared/lib/hash';

export type SignatureScheme = TypedSignature['scheme'];

export type SignatureSchemeFacts =
    | { scheme: typeof SIGNATURE_SCHEME.ed25519 }
    | {
          scheme: typeof SIGNATURE_SCHEME.mlDsa44;
          bump: number;
          publicKey: Uint8Array;
          /** Lowercase hex, a short handle for the 1312-byte key. */
          publicKeySha256: string;
          signatureByteLength: number;
      };

export function signatureSchemeLabel(scheme: SignatureScheme): string {
    switch (scheme) {
        case SIGNATURE_SCHEME.ed25519:
            return 'Ed25519';
        case SIGNATURE_SCHEME.mlDsa44:
            return 'ML-DSA-44';
    }
}

export function toSignatureSchemeFacts(typedSignature: TypedSignature): SignatureSchemeFacts {
    if (!isMlDsa44Signature(typedSignature)) return { scheme: SIGNATURE_SCHEME.ed25519 };
    return {
        bump: typedSignature.bump,
        publicKey: typedSignature.mlDsaPublicKey,
        publicKeySha256: sha256Hex(typedSignature.mlDsaPublicKey),
        scheme: SIGNATURE_SCHEME.mlDsa44,
        signatureByteLength: typedSignature.signature.length,
    };
}
