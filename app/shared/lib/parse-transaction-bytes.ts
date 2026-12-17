import { decodeWireTransaction, type TypedSignature } from '@explorer/parsers/transaction';

/** Minimum byte length for a valid Solana transaction message. */
export const MIN_MESSAGE_LENGTH =
    3 + // header
    1 + // accounts length
    32 + // accounts, must have at least one address for fees
    32 + // recent blockhash
    1; // instructions length

/**
 * Determines whether `bytes` is a full transaction (signatures + message) or a
 * bare message, and returns the message portion either way.
 *
 * Tries to decode as a wire-format transaction first. If that fails (e.g. the
 * input is a bare message with no signatures), falls back to treating the
 * entire input as a raw message.
 *
 * Returns `signatures` only when the input is a full transaction.
 */
export function parseTransactionBytes(bytes: Uint8Array): {
    messageBytes: Uint8Array;
    signatures?: (TypedSignature | undefined)[];
} {
    let transaction;
    try {
        // A bare message can accidentally decode as a transaction when its first byte is a plausible compact-u16
        // signature count. The decoder rejects that match: its message carries trailing bytes and does not round-trip.
        transaction = decodeWireTransaction(bytes);
    } catch {
        return { messageBytes: bytes };
    }

    const signatures = [...transaction.signatures];
    return {
        messageBytes: transaction.messageBytes,
        ...(signatures.some(Boolean) ? { signatures } : undefined),
    };
}
