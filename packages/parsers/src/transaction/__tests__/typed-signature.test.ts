import { getBase58Decoder, getBase58Encoder, SolanaError } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { gen } from '../../__tests__/gen.js';
import { MalformedTransactionError } from '../errors.js';
import { SIGNATURE_SCHEME } from '../constants.js';
import {
    decodeTypedSignatures,
    entrySizeFromSignerAddress,
    isEd25519Signature,
    isMlDsa44Signature,
    parseTypedSignatures,
    typedSignatureToBase58,
} from '../typed-signature.js';
import {
    ED25519_SIGNATURE,
    ed25519Entry,
    EDGENET_ED25519_SIGNER,
    EDGENET_ML_DSA_44_SIGNER,
    ML_DSA_44_SIGNATURE,
    mlDsa44Entry,
    mlDsa44EntryBase58,
} from './fixtures.js';

const BASE58_DECODER = getBase58Decoder();

describe('decodeTypedSignatures', () => {
    it('should decode an Ed25519 entry to its base58 signature', () => {
        expect(decodeTypedSignatures(ed25519Entry(), 0, 1)).toEqual([ED25519_SIGNATURE]);
    });

    it('should decode an ML-DSA-44 entry to its bump, public key and signature', () => {
        expect(decodeTypedSignatures(mlDsa44Entry(), 0, 1)).toEqual([ML_DSA_44_SIGNATURE]);
    });

    it('should keep signer order for mixed schemes, starting at the offset', () => {
        const bytes = new Uint8Array([7, ...mlDsa44Entry(), ...ed25519Entry()]);

        expect(decodeTypedSignatures(bytes, 1, 2)).toEqual([ML_DSA_44_SIGNATURE, ED25519_SIGNATURE]);
    });

    it('should reject an unknown scheme byte', () => {
        const bytes = new Uint8Array([0x02, ...new Uint8Array(64)]);

        expect(() => decodeTypedSignatures(bytes, 0, 1)).toThrow('Unknown signature scheme: 2.');
    });

    it.each([
        ['Ed25519', ed25519Entry()],
        ['ML-DSA-44', mlDsa44Entry()],
    ])('should reject a truncated %s entry', (_label, entry) => {
        expect(() => decodeTypedSignatures(entry.slice(0, -1), 0, 1)).toThrow(MalformedTransactionError);
    });

    it('should reject bytes after the last entry', () => {
        const bytes = new Uint8Array([...ed25519Entry(), 0]);

        expect(() => decodeTypedSignatures(bytes, 0, 1)).toThrow('Found 1 bytes after the last typed signature.');
    });

    it('should reject fewer entries than signers', () => {
        expect(() => decodeTypedSignatures(ed25519Entry(), 0, 2)).toThrow(
            'The transaction has fewer typed signatures than required signers.',
        );
    });
});

describe('parseTypedSignatures', () => {
    it.each([1, 2] as const)('should parse an Ed25519 string on a v%s transaction', version => {
        expect(parseTypedSignatures([gen.signature(1)], version)).toEqual([
            { scheme: SIGNATURE_SCHEME.ed25519, signature: gen.signature(1) },
        ]);
    });

    it('should parse an ML-DSA-44 entry from a v2 json string', () => {
        expect(parseTypedSignatures([mlDsa44EntryBase58()], 2)).toEqual([ML_DSA_44_SIGNATURE]);
    });

    it('should reject an ML-DSA-44 string on a v1 transaction', () => {
        expect(() => parseTypedSignatures([mlDsa44EntryBase58()], 1)).toThrow(SolanaError);
    });

    it.each([
        ['a 65-byte Ed25519 entry', new Uint8Array([0x00, ...new Uint8Array(64).fill(1)])],
        ['an entry of ML-DSA-44 length with the Ed25519 scheme', mlDsa44Entry(0x00)],
    ])('should reject a v2 string that is neither 64 bytes nor a whole entry: %s', (_label, bytes) => {
        expect(() => parseTypedSignatures([BASE58_DECODER.decode(bytes)], 2)).toThrow(MalformedTransactionError);
    });

    it('should keep an undefined slot', () => {
        expect(parseTypedSignatures([undefined, gen.signature(1)], 2)).toEqual([
            undefined,
            { scheme: SIGNATURE_SCHEME.ed25519, signature: gen.signature(1) },
        ]);
    });
});

describe('isEd25519Signature', () => {
    it('should accept an Ed25519 signature and reject an ML-DSA-44 one', () => {
        expect(isEd25519Signature(ED25519_SIGNATURE)).toBe(true);
        expect(isEd25519Signature(ML_DSA_44_SIGNATURE)).toBe(false);
    });
});

describe('isMlDsa44Signature', () => {
    it('should accept an ML-DSA-44 signature and reject an Ed25519 one', () => {
        expect(isMlDsa44Signature(ML_DSA_44_SIGNATURE)).toBe(true);
        expect(isMlDsa44Signature(ED25519_SIGNATURE)).toBe(false);
    });
});

describe('typedSignatureToBase58', () => {
    it('should return the base58 signature of an Ed25519 entry', () => {
        expect(typedSignatureToBase58(ED25519_SIGNATURE)).toBe(gen.signature(1));
    });

    it('should return base58 of the whole entry for an ML-DSA-44 signature', () => {
        expect(typedSignatureToBase58(ML_DSA_44_SIGNATURE)).toBe(mlDsa44EntryBase58());
    });

    it('should return base58 of the signature alone for an ML-DSA-44 signature with mlDsa44SignatureOnly', () => {
        const signatureOnly = typedSignatureToBase58(ML_DSA_44_SIGNATURE, { mlDsa44SignatureOnly: true });

        expect(getBase58Encoder().encode(signatureOnly)).toEqual(ML_DSA_44_SIGNATURE.signature);
    });

    it.each([
        ['an Ed25519', ED25519_SIGNATURE],
        ['an ML-DSA-44', ML_DSA_44_SIGNATURE],
    ] as const)('should round trip %s signature through parseTypedSignatures for v2', (_label, typedSignature) => {
        expect(parseTypedSignatures([typedSignatureToBase58(typedSignature)], 2)).toEqual([typedSignature]);
    });
});

describe('entrySizeFromSignerAddress', () => {
    it('should return the Ed25519 entry size for an on-curve signer address', () => {
        expect(entrySizeFromSignerAddress(EDGENET_ED25519_SIGNER)).toBe(65);
    });

    it('should return the ML-DSA-44 entry size for an off-curve signer address', () => {
        expect(entrySizeFromSignerAddress(EDGENET_ML_DSA_44_SIGNER)).toBe(3734);
    });
});
