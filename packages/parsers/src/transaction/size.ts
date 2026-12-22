import {
    type CompiledTransactionMessage,
    getCompiledTransactionMessageDecoder,
    getShortU16Encoder,
    LEGACY_TRANSACTION_SIZE_LIMIT,
    V1_TRANSACTION_SIZE_LIMIT,
} from '@solana/kit';

import { ED25519_SIGNATURE_BYTES, entrySizeFromSignerAddress } from './typed-signature.js';
import type { ParsedTransaction } from './types.js';
import { isV1MessageBytes, isV2MessageBytes } from './version.js';
import { decodeTransactionMessage } from './wire.js';

/**
 * kit's `getTransactionSizeLimit` accepts only a kit `Transaction`.
 * Callers hold a parsed transaction, a compiled message or message bytes, so this function accepts all three.
 */
export function transactionSizeLimit(source: ParsedTransaction | CompiledTransactionMessage | Uint8Array): number {
    return hasV1SizeLimit(source) ? V1_TRANSACTION_SIZE_LIMIT : LEGACY_TRANSACTION_SIZE_LIMIT;
}

/** The size of the whole transaction that carries this message, computed from the message alone. */
export function transactionWireSize(messageBytes: Uint8Array): number {
    return isV2MessageBytes(messageBytes) ? v2WireSize(messageBytes) : upToV1WireSize(messageBytes);
}

/** Legacy and v0 prefix the signature count. v1 has no prefix: the count is read from the message header. */
function upToV1WireSize(messageBytes: Uint8Array): number {
    const compiled = getCompiledTransactionMessageDecoder().decode(messageBytes);
    const numSignatures = compiled.header.numSignerAccounts;
    const signatureCountPrefix = compiled.version === 1 ? 0 : getShortU16Encoder().getSizeFromValue(numSignatures);

    return signatureCountPrefix + ED25519_SIGNATURE_BYTES * numSignatures + messageBytes.length;
}

/** v2 has no signature-count prefix. Each signer adds one typed signature entry, sized by its scheme. */
function v2WireSize(messageBytes: Uint8Array): number {
    const { compiledMessage } = decodeTransactionMessage(messageBytes);
    const signers = compiledMessage.staticAccounts.slice(0, compiledMessage.header.numSignerAccounts);
    return signers.reduce((size, signer) => size + entrySizeFromSignerAddress(signer), messageBytes.length);
}

/** SIMD-0759 gives v2 the size limit of v1. */
function hasV1SizeLimit(source: ParsedTransaction | CompiledTransactionMessage | Uint8Array): boolean {
    if (source instanceof Uint8Array) return isV1MessageBytes(source) || isV2MessageBytes(source);
    return source.version === 1 || source.version === 2;
}
