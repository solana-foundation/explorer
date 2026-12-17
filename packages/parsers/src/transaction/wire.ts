import {
    bytesEqual,
    getBase58Decoder,
    getCompiledTransactionMessageDecoder,
    getCompiledTransactionMessageEncoder,
    getTransactionDecoder,
    isSolanaError,
    type ReadonlyUint8Array,
    SOLANA_ERROR__TRANSACTION__INVALID_CONFIG_MASK_PRIORITY_FEE_BITS,
    SOLANA_ERROR__TRANSACTION__VERSION_NUMBER_NOT_SUPPORTED,
    type Transaction,
} from '@solana/kit';

import {
    InvalidTransactionConfigError,
    MalformedTransactionError,
    UnsupportedTransactionVersionError,
} from './errors.js';
import { decodeTypedSignatures, toEd25519Signature } from './typed-signature.js';
import type { CompiledMessage, TransactionVersion, TypedSignature } from './types.js';
import { isV2MessageBytes, toV1MessageBytes } from './version.js';

const BASE58_DECODER = getBase58Decoder();

export type DecodedWireTransaction = {
    /** kit's compiled message. A v2 message decodes as v1, since both use the SIMD-0385 layout. */
    compiledMessage: CompiledMessage;
    /** The message bytes as signed, a copy the caller owns. A v2 message keeps its 0x82 version byte. */
    messageBytes: Uint8Array;
    /** `signatures[i]` maps to signer `i`. `undefined` marks an unsigned legacy, v0 or v1 slot. */
    signatures: readonly (TypedSignature | undefined)[];
    version: TransactionVersion;
};

/**
 * Throws UnsupportedTransactionVersionError, InvalidTransactionConfigError or MalformedTransactionError.
 * Byte 0 tells the envelopes apart: legacy and v0 start with the signature count, v1 and v2 with the message.
 */
export function decodeWireTransaction(bytes: Uint8Array): DecodedWireTransaction {
    return isV2MessageBytes(bytes) ? decodeV2WireTransaction(bytes) : decodeKitWireTransaction(bytes);
}

/**
 * Decodes message bytes into a compiled message, without the round-trip check of `fromMessageBytes`.
 * Ignores bytes past the end of the message and may decode a truncated message.
 * For input that can carry extra bytes. Re-encode the result before sending or measuring it.
 * Throws {@link UnsupportedTransactionVersionError}, {@link InvalidTransactionConfigError}
 * or {@link MalformedTransactionError}.
 */
export function decodeCompiledMessage(bytes: Uint8Array): CompiledMessage {
    return tryRunDecode(() => getCompiledTransactionMessageDecoder().decode(bytes));
}

/** Exported for module use, not from index.ts. */
export function decodeMessageBytes(bytes: Uint8Array): CompiledMessage {
    const compiled = decodeCompiledMessage(bytes);
    assertCanonicalMessage(compiled, bytes);
    return compiled;
}

/** The message decoder ignores trailing bytes and can decode a truncated message. A round trip detects both. */
export function assertCanonicalMessage(compiled: CompiledMessage, bytes: ReadonlyUint8Array): void {
    const encoded = getCompiledTransactionMessageEncoder().encode(compiled);
    if (!bytesEqual(encoded, bytes)) {
        throw new Error(
            `Transaction message bytes have trailing data or a non-canonical encoding: ` +
                `${bytes.length} bytes in, ${encoded.length} bytes re-encoded.`,
        );
    }
}

export function tryRunDecode<T>(decode: () => T): T {
    try {
        return decode();
    } catch (error) {
        if (isSolanaError(error, SOLANA_ERROR__TRANSACTION__VERSION_NUMBER_NOT_SUPPORTED)) {
            throw new UnsupportedTransactionVersionError(error.context.unsupportedVersion);
        }
        if (isSolanaError(error, SOLANA_ERROR__TRANSACTION__INVALID_CONFIG_MASK_PRIORITY_FEE_BITS)) {
            throw new InvalidTransactionConfigError(`Invalid transaction config mask: ${error.context.mask}.`, {
                cause: error,
            });
        }
        throw new MalformedTransactionError('Transaction could not be decoded.', { cause: error });
    }
}

/** kit reads 64-byte signatures and rejects version 2, so it gets the message bytes alone. */
function decodeV2WireTransaction(bytes: Uint8Array): DecodedWireTransaction {
    const v1Bytes = toV1MessageBytes(bytes);
    // The decoder stops at the end of the message, where the typed signatures start.
    const [compiledMessage, messageLength] = tryRunDecode(() =>
        getCompiledTransactionMessageDecoder().read(v1Bytes, 0),
    );
    assertCanonicalMessage(compiledMessage, v1Bytes.subarray(0, messageLength));

    return {
        compiledMessage,
        messageBytes: bytes.slice(0, messageLength),
        signatures: decodeTypedSignatures(bytes, messageLength, compiledMessage.header.numSignerAccounts),
        version: 2,
    };
}

function decodeKitWireTransaction(bytes: Uint8Array): DecodedWireTransaction {
    const { compiledMessage, transaction } = tryRunDecode(() => {
        const decoded = getTransactionDecoder().decode(bytes);
        return {
            compiledMessage: getCompiledTransactionMessageDecoder().decode(decoded.messageBytes),
            transaction: decoded,
        };
    });
    assertCanonicalMessage(compiledMessage, transaction.messageBytes);

    return {
        compiledMessage,
        messageBytes: new Uint8Array(transaction.messageBytes),
        signatures: toTypedSignatures(transaction.signatures),
        version: compiledMessage.version,
    };
}

function toTypedSignatures(signatures: Transaction['signatures']): (TypedSignature | undefined)[] {
    return Object.values(signatures).map(bytes =>
        bytes ? toEd25519Signature(BASE58_DECODER.decode(bytes)) : undefined,
    );
}
