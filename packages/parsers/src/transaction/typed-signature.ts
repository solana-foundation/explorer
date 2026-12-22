import {
    type Address,
    getBase58Decoder,
    getBase58Encoder,
    getU8Decoder,
    isOffCurveAddress,
    mergeBytes,
    type ReadonlyUint8Array,
    signature,
} from '@solana/kit';

import { ML_DSA_44_PUBLIC_KEY_BYTES, ML_DSA_44_SIGNATURE_BYTES } from '../ml-dsa-44/constants.js';
import { MalformedTransactionError } from './errors.js';
import { SIGNATURE_SCHEME } from './constants.js';
import type { TransactionVersion, TypedSignature } from './types.js';
import { V2_TRANSACTION_VERSION } from './version.js';

const BASE58_DECODER = getBase58Decoder();
const BASE58_ENCODER = getBase58Encoder();
const U8_DECODER = getU8Decoder();

const SCHEME_BYTES = 1;
const BUMP_BYTES = 1;
const ED25519_SCHEME = 0x00;
/** Exported for module use, not from index.ts. */
export const ED25519_SIGNATURE_BYTES = 64;
/** Exported for module use, not from index.ts. */
export const ED25519_ENTRY_BYTES: number = SCHEME_BYTES + ED25519_SIGNATURE_BYTES;
/** Exported for module use, not from index.ts. */
export const ML_DSA_44_SCHEME = 0x01;
const ML_DSA_44_ENTRY_BYTES = SCHEME_BYTES + BUMP_BYTES + ML_DSA_44_PUBLIC_KEY_BYTES + ML_DSA_44_SIGNATURE_BYTES;

/** Reads one scheme-prefixed entry per signer from `offset`. The entries must end the bytes. */
export function decodeTypedSignatures(bytes: Uint8Array, offset: number, signersCount: number): TypedSignature[] {
    const signatures: TypedSignature[] = [];
    let entryStart = offset;
    for (let signerIndex = 0; signerIndex < signersCount; signerIndex++) {
        const [entry, entryEnd] = readTypedSignatureEntry(bytes, entryStart);
        signatures.push(entry);
        entryStart = entryEnd;
    }
    if (entryStart !== bytes.length) {
        throw new MalformedTransactionError(`Found ${bytes.length - entryStart} bytes after the last typed signature.`);
    }
    return signatures;
}

/** Reads RPC strings: base58 of a 64-byte Ed25519 signature, or, for v2 only, base58 of a whole ML-DSA-44 entry. */
export function parseTypedSignatures(
    signatures: readonly (string | undefined)[],
    version: TransactionVersion,
): (TypedSignature | undefined)[] {
    return signatures.map(signatureString => {
        if (signatureString === undefined) return undefined;
        return version === V2_TRANSACTION_VERSION
            ? parseV2Signature(signatureString)
            : toEd25519Signature(signatureString);
    });
}

/**
 * Base58 of a typed signature. Ed25519 gives the signature.
 * ML-DSA-44 gives the whole entry, the RPC string that {@link parseTypedSignatures} reads back.
 * With `mlDsa44SignatureOnly`, it gives the signature alone, without the scheme byte, bump and public key.
 */
export function typedSignatureToBase58(
    typedSignature: TypedSignature,
    { mlDsa44SignatureOnly = false }: { mlDsa44SignatureOnly?: boolean } = {},
): string {
    if (isEd25519Signature(typedSignature)) return typedSignature.signature;
    return BASE58_DECODER.decode(mlDsa44SignatureOnly ? typedSignature.signature : encodeMlDsa44Entry(typedSignature));
}

/**
 * Exported for module use, not from index.ts.
 * The wire size of a signer's entry, from its address alone: an ML-DSA-44 signer address is a derived address,
 * off the Ed25519 curve, and an Ed25519 signer address is its public key, on the curve.
 * Holds while SIMD-0759 defines only these two schemes.
 */
export function entrySizeFromSignerAddress(signerAddress: Address): number {
    return isOffCurveAddress(signerAddress) ? ML_DSA_44_ENTRY_BYTES : ED25519_ENTRY_BYTES;
}

export function toEd25519Signature(value: string): TypedSignature {
    return { scheme: SIGNATURE_SCHEME.ed25519, signature: signature(value) };
}

export function isEd25519Signature(
    typedSignature: TypedSignature,
): typedSignature is Extract<TypedSignature, { scheme: typeof SIGNATURE_SCHEME.ed25519 }> {
    return typedSignature.scheme === SIGNATURE_SCHEME.ed25519;
}

export function isMlDsa44Signature(
    typedSignature: TypedSignature,
): typedSignature is Extract<TypedSignature, { scheme: typeof SIGNATURE_SCHEME.mlDsa44 }> {
    return typedSignature.scheme === SIGNATURE_SCHEME.mlDsa44;
}

/** The RPC writes an Ed25519 signature as plain base58 and any other scheme as base58 of its whole entry. */
function parseV2Signature(value: string): TypedSignature {
    const bytes = BASE58_ENCODER.encode(value);
    if (bytes.length === ED25519_SIGNATURE_BYTES) return toEd25519Signature(value);
    if (bytes.length === ML_DSA_44_ENTRY_BYTES && bytes[0] === ML_DSA_44_SCHEME) return readMlDsa44Entry(bytes, 0);

    throw new MalformedTransactionError(
        `A v2 signature string must decode to a ${ED25519_SIGNATURE_BYTES}-byte Ed25519 signature ` +
            `or a ${ML_DSA_44_ENTRY_BYTES}-byte ML-DSA-44 entry, not ${bytes.length} bytes.`,
    );
}

function readTypedSignatureEntry(bytes: Uint8Array, entryStart: number): [TypedSignature, number] {
    const scheme = bytes[entryStart];
    if (scheme === ED25519_SCHEME) {
        const entryEnd = assertEntryEndWithin(bytes, entryStart + ED25519_ENTRY_BYTES);
        return [
            toEd25519Signature(BASE58_DECODER.decode(bytes.subarray(entryStart + SCHEME_BYTES, entryEnd))),
            entryEnd,
        ];
    }
    if (scheme === ML_DSA_44_SCHEME) {
        const entryEnd = assertEntryEndWithin(bytes, entryStart + ML_DSA_44_ENTRY_BYTES);
        return [readMlDsa44Entry(bytes, entryStart), entryEnd];
    }
    if (scheme === undefined) {
        throw new MalformedTransactionError('The transaction has fewer typed signatures than required signers.');
    }
    throw new MalformedTransactionError(`Unknown signature scheme: ${scheme}.`);
}

function assertEntryEndWithin(bytes: Uint8Array, entryEnd: number): number {
    if (entryEnd > bytes.length) {
        throw new MalformedTransactionError(`A typed signature ends past the transaction, at byte ${entryEnd}.`);
    }
    return entryEnd;
}

/** The caller checks that the whole entry fits in `bytes`. The result owns copies of the key and signature. */
function readMlDsa44Entry(bytes: ReadonlyUint8Array, offset: number): TypedSignature {
    const bumpOffset = offset + SCHEME_BYTES;
    const publicKeyStart = bumpOffset + BUMP_BYTES;
    const signatureStart = publicKeyStart + ML_DSA_44_PUBLIC_KEY_BYTES;
    return {
        bump: U8_DECODER.decode(bytes, bumpOffset),
        mlDsaPublicKey: bytes.slice(publicKeyStart, signatureStart),
        scheme: SIGNATURE_SCHEME.mlDsa44,
        signature: bytes.slice(signatureStart, signatureStart + ML_DSA_44_SIGNATURE_BYTES),
    };
}

function encodeMlDsa44Entry({
    bump,
    mlDsaPublicKey,
    signature: mlDsaSignature,
}: Extract<TypedSignature, { scheme: typeof SIGNATURE_SCHEME.mlDsa44 }>): Uint8Array {
    return mergeBytes([new Uint8Array([ML_DSA_44_SCHEME, bump]), mlDsaPublicKey, mlDsaSignature]);
}
