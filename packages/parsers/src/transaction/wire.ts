import {
    bytesEqual,
    getBase58Decoder,
    getCompiledTransactionMessageDecoder,
    getCompiledTransactionMessageEncoder,
    getTransactionDecoder,
    getTransactionEncoder,
    isSolanaError,
    mergeBytes,
    type ReadonlyUint8Array,
    type SignaturesMap,
    SOLANA_ERROR__TRANSACTION__INVALID_CONFIG_MASK_PRIORITY_FEE_BITS,
    SOLANA_ERROR__TRANSACTION__VERSION_NUMBER_NOT_SUPPORTED,
    type Transaction,
} from '@solana/kit';

import {
    InvalidTransactionConfigError,
    MalformedTransactionError,
    UnsupportedTransactionVersionError,
} from './errors.js';
import { decodeTypedSignatures, ED25519_ENTRY_BYTES, toEd25519Signature } from './typed-signature.js';
import type { CompiledMessage, TransactionVersion, TypedSignature } from './types.js';
import { isV2MessageBytes, toV1MessageBytes, toV2MessageBytes, V2_TRANSACTION_VERSION } from './version.js';

const BASE58_DECODER = getBase58Decoder();
const MESSAGE_ENCODER = getCompiledTransactionMessageEncoder();
const TRANSACTION_ENCODER = getTransactionEncoder();

export type DecodedWireTransaction = {
    /** kit's compiled message. A v2 message decodes as v1, since both use the SIMD-0385 layout. */
    compiledMessage: CompiledMessage;
    /** The message bytes as signed, a copy the caller owns. A v2 message keeps its 0x82 version byte. */
    messageBytes: Uint8Array;
    /** `signatures[i]` maps to signer `i`. `undefined` marks an unsigned legacy, v0 or v1 slot. */
    signatures: readonly (TypedSignature | undefined)[];
    version: TransactionVersion;
};

export type DecodedTransactionMessage = {
    /** kit's compiled message. A v2 message decodes as v1, since both use the SIMD-0385 layout. */
    compiledMessage: CompiledMessage;
    /** kit's re-encoding of the message, without trailing bytes. A v2 message keeps its 0x82 version byte. */
    messageBytes: Uint8Array;
    version: TransactionVersion;
};

/** Decodes a bare message of any version and drops bytes past its end. Throws like {@link decodeCompiledMessage}. */
export function decodeTransactionMessage(bytes: Uint8Array): DecodedTransactionMessage {
    if (!isV2MessageBytes(bytes)) {
        const compiledMessage = decodeCompiledMessage(bytes);
        return {
            compiledMessage,
            messageBytes: new Uint8Array(MESSAGE_ENCODER.encode(compiledMessage)),
            version: compiledMessage.version,
        };
    }
    // kit's message decoder rejects version 2. SIMD-0759 encodes a v2 message as a v1 message with byte 0x82,
    // so kit decodes a 0x81 copy, and the re-encoding gets byte 0x82 back, because the signers signed 0x82.
    const compiledMessage = decodeCompiledMessage(toV1MessageBytes(bytes));
    return {
        compiledMessage,
        messageBytes: toV2MessageBytes(MESSAGE_ENCODER.encode(compiledMessage)),
        version: V2_TRANSACTION_VERSION,
    };
}

/**
 * An unsigned transaction for simulateTransaction with sigVerify off.
 * Holds a zero signature per signer, in the layout of the message version.
 */
export function encodeUnsignedWireTransaction(messageBytes: Uint8Array): Uint8Array {
    const message = decodeTransactionMessage(messageBytes);
    return message.version === V2_TRANSACTION_VERSION
        ? encodeUnsignedTransactionV2(message)
        : encodeUnsignedTransactionUpToV1(message);
}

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

/** The message decoder ignores trailing bytes and can decode a truncated message. A round trip detects both. */
export function assertCanonicalMessage(encodedBytes: ReadonlyUint8Array, bytes: ReadonlyUint8Array): void {
    if (!bytesEqual(encodedBytes, bytes)) {
        throw new Error(
            `Transaction message bytes have trailing data or a non-canonical encoding: ` +
                `${bytes.length} bytes in, ${encodedBytes.length} bytes re-encoded.`,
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
    // SIMD-0759 encodes a v2 message as a v1 message with byte 0x82. `messageBytes` keeps the signed 0x82 bytes.
    const v1Bytes = toV1MessageBytes(bytes);
    // The decoder stops at the end of the message, where the typed signatures start.
    const [compiledMessage, messageLength] = tryRunDecode(() =>
        getCompiledTransactionMessageDecoder().read(v1Bytes, 0),
    );
    assertCanonicalMessage(MESSAGE_ENCODER.encode(compiledMessage), v1Bytes.subarray(0, messageLength));

    return {
        compiledMessage,
        messageBytes: bytes.slice(0, messageLength),
        signatures: decodeTypedSignatures(bytes, messageLength, compiledMessage.header.numSignerAccounts),
        version: V2_TRANSACTION_VERSION,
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
    assertCanonicalMessage(MESSAGE_ENCODER.encode(compiledMessage), transaction.messageBytes);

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

function encodeUnsignedTransactionV2({ compiledMessage, messageBytes }: DecodedTransactionMessage): Uint8Array {
    // kit's transaction encoder writes 64 bytes per signer with no scheme byte, which a v2 node rejects.
    // ED25519_SCHEME is 0x00, so zero-filled bytes are Ed25519 entries of zeros.
    const entries = new Uint8Array(compiledMessage.header.numSignerAccounts * ED25519_ENTRY_BYTES);
    return mergeBytes([messageBytes, entries]);
}

function encodeUnsignedTransactionUpToV1({ compiledMessage, messageBytes }: DecodedTransactionMessage): Uint8Array {
    const signers = compiledMessage.staticAccounts.slice(0, compiledMessage.header.numSignerAccounts);
    // kit encodes a null signature as a zero-filled slot.
    const signatures: SignaturesMap = Object.fromEntries(signers.map(signer => [signer, null]));
    // eslint-disable-next-line typescript/consistent-type-assertions -- kit's message encoding, which kit brands
    const transaction = { messageBytes, signatures } as unknown as Transaction;
    return new Uint8Array(TRANSACTION_ENCODER.encode(transaction));
}
