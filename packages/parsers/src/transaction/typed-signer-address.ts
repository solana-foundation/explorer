import { sha256 } from '@noble/hashes/sha256';
import { concatBytes, utf8ToBytes } from '@noble/hashes/utils';
import { type Address, getAddressDecoder, getAddressEncoder, isOffCurveAddress } from '@solana/kit';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';

import type { SIGNATURE_SCHEME } from './constants.js';
import { ML_DSA_44_SCHEME } from './typed-signature.js';
import type { TypedSignature } from './types.js';

/** `TYPED_SIGNER_SEED` of the SIMD-0759 reference SDK. */
const TYPED_SIGNER_SEED = utf8ToBytes('typed-signer');
/** Hashed last into every program derived address, as `create_program_address` does. */
const PROGRAM_DERIVED_ADDRESS_MARKER = utf8ToBytes('ProgramDerivedAddress');
const MAX_BYTE = 255;
const ADDRESS_DECODER = getAddressDecoder();
const SYSTEM_PROGRAM_ADDRESS_BYTES = new Uint8Array(getAddressEncoder().encode(SYSTEM_PROGRAM_ADDRESS));

/**
 * The account address of an ML-DSA-44 signer, a System Program derived address from the entry's own bump.
 * `undefined` when the address is on the Ed25519 curve or the bump is not a byte.
 * `derive_address` of https://github.com/blueshift-gg/solana-sdk/blob/8259feca70875eac170ece593df7e24d16926744/typed-signature/src/lib.rs
 */
export function deriveTypedSignerAddress(
    typedSignature: Extract<TypedSignature, { scheme: typeof SIGNATURE_SCHEME.mlDsa44 }>,
): Address | undefined {
    const { bump, mlDsaPublicKey } = typedSignature;
    if (!isByte(bump)) return undefined;

    const addressBytes = sha256(
        concatBytes(
            TYPED_SIGNER_SEED,
            Uint8Array.of(ML_DSA_44_SCHEME),
            sha256(mlDsaPublicKey),
            Uint8Array.of(bump),
            SYSTEM_PROGRAM_ADDRESS_BYTES,
            PROGRAM_DERIVED_ADDRESS_MARKER,
        ),
    );
    const signerAddress = ADDRESS_DECODER.decode(addressBytes);
    return isOffCurveAddress(signerAddress) ? signerAddress : undefined;
}

function isByte(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value <= MAX_BYTE;
}
