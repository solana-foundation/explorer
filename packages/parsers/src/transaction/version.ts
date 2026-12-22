import type { ReadonlyUint8Array } from '@solana/kit';

import { MalformedTransactionError, UnsupportedTransactionVersionError } from './errors.js';
import type { RpcTransactionVersion, TransactionVersion } from './types.js';

/**
 * The v1 wire prefix: the version flag bit (0x80) with version number 1.
 * This byte identifies v1.
 * A legacy message opens with its signer count, which never sets the flag bit.
 * A v0 message opens with 0x80.
 */
const V1_MESSAGE_PREFIX = 0x81;

/** The v2 wire prefix: the version flag bit (0x80) with version number 2. */
const V2_MESSAGE_PREFIX = 0x82;

export const V2_TRANSACTION_VERSION = 2;

/** The newest version the parser reads, sent as the RPC `maxSupportedTransactionVersion`. */
export const MAX_PARSED_TRANSACTION_VERSION = 2;

export function isV1MessageBytes(bytes: Uint8Array): boolean {
    return bytes.length > 0 && bytes[0] === V1_MESSAGE_PREFIX;
}

export function isV2MessageBytes(bytes: Uint8Array): boolean {
    return bytes[0] === V2_MESSAGE_PREFIX;
}

/**
 * A copy of v2 bytes with the v1 version byte, for decoders that read v1 only. Throws unless byte 0 is 0x82.
 * SIMD-0759 encodes a v2 message as a v1 message with another version byte, so the copy reads as v1.
 */
export function toV1MessageBytes(bytes: Uint8Array): Uint8Array {
    if (!isV2MessageBytes(bytes)) {
        throw new MalformedTransactionError(`Expected v2 message bytes, which start with ${V2_MESSAGE_PREFIX}.`);
    }
    const v1Bytes = bytes.slice();
    v1Bytes[0] = V1_MESSAGE_PREFIX;
    return v1Bytes;
}

/**
 * Exported for module use, not from index.ts.
 * A copy of v1 bytes with the v2 version byte, the inverse of {@link toV1MessageBytes}.
 * kit re-encodes a v2 message as v1, and the signers signed byte 0x82, so the copy gets 0x82 back.
 */
export function toV2MessageBytes(v1Bytes: ReadonlyUint8Array): Uint8Array {
    const v2Bytes = new Uint8Array(v1Bytes);
    v2Bytes[0] = V2_MESSAGE_PREFIX;
    return v2Bytes;
}

/**
 * The RPC reports the version outside the message, so it is checked before the message is read.
 * Throws `UnsupportedTransactionVersionError` for an absent version and for any version other than legacy, 0, 1 and 2.
 */
export function normalizeVersion(version: RpcTransactionVersion | undefined): TransactionVersion {
    const reported = typeof version === 'bigint' ? Number(version) : version;
    if (reported === 'legacy' || reported === 0 || reported === 1 || reported === 2) return reported;
    throw new UnsupportedTransactionVersionError(version);
}
