import { blake3 } from '@noble/hashes/blake3';
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import { getBase58Decoder, isSignature, type Signature, signature } from '@solana/kit';

import { isEd25519Signature } from './typed-signature.js';
import type { ParsedTransaction } from './types.js';

declare const transactionId: unique symbol;
/** BLAKE3("solana-tx-message-v1" || message bytes) as 64 hex chars. The format is open in SIMD discussion #763. */
export type TransactionId = string & { readonly [transactionId]: true };

/**
 * The base58 key the RPC indexes a transaction by: the transaction ID for v2, otherwise the first signature.
 * For v2 that is `index_key` of the SIMD-0759 reference SDK: the 32-byte ID, then 32 bytes of 0xff.
 * https://github.com/blueshift-gg/solana-sdk/blob/8259feca70875eac170ece593df7e24d16926744/transaction/src/txid.rs
 */
export type TransactionIndexKey = Signature;

/** Written before the message bytes, as `hash_raw_message` of the reference SDK does. */
const TRANSACTION_ID_DOMAIN = utf8ToBytes('solana-tx-message-v1');
/** A v2 transaction ID as 64 hex chars in either case, as the reference `from_hex` reads it. */
const HEX_TRANSACTION_ID_PATTERN = /^[0-9a-f]{64}$/i;
/** The upper half of an index key. Not a canonical Ed25519 scalar, so a key never collides with a real signature. */
const INDEX_KEY_PADDING = 0xff;
/** Signature-shaped, so an index key fits every RPC parameter and index that takes a signature. */
const INDEX_KEY_BYTES = 64;
const BASE58_DECODER = getBase58Decoder();

/** Lowercase hex, as the reference `to_hex` writes it. Exported for parse.ts and tests, not from index.ts. */
export function computeTransactionId(messageBytes: Uint8Array): TransactionId {
    const digest = blake3(concatBytes(TRANSACTION_ID_DOMAIN, messageBytes));
    // eslint-disable-next-line typescript/consistent-type-assertions -- the hex of a 32-byte digest is always an ID
    return bytesToHex(digest) as TransactionId;
}

/**
 * True when {@link toTransactionIndexKey} accepts the value: a base58 index key, or a v2 ID as 64 hex chars.
 * Never throws. Accepts uppercase and lowercase hex, as `parse_index_key` of the reference SDK does.
 */
export function isTransactionIndexKey(value: string): boolean {
    return HEX_TRANSACTION_ID_PATTERN.test(value) || isBase58Signature(value);
}

/** Converts a v2 hex ID to its index key. Asserts that any other value is a base58 index key. */
export function toTransactionIndexKey(value: string): TransactionIndexKey {
    return HEX_TRANSACTION_ID_PATTERN.test(value) ? toIndexKey(value) : signature(value);
}

/** The base58 index key of the ID for v2, otherwise the first signature. `undefined` when neither is known. */
export function getTransactionIndexKey(transaction: ParsedTransaction): TransactionIndexKey | undefined {
    if (transaction.version === 2) {
        return transaction.transactionId ? toIndexKey(transaction.transactionId) : undefined;
    }
    const [firstSignature] = transaction.signatures;
    return firstSignature && isEd25519Signature(firstSignature) ? firstSignature.signature : undefined;
}

/** `index_key` of the reference SDK. Takes a hex ID in either case. */
function toIndexKey(hexTransactionId: string): TransactionIndexKey {
    const indexKey = new Uint8Array(INDEX_KEY_BYTES).fill(INDEX_KEY_PADDING);
    indexKey.set(hexToBytes(hexTransactionId));
    return signature(BASE58_DECODER.decode(indexKey));
}

/** kit's `isSignature` throws for a character outside the base58 alphabet. */
function isBase58Signature(value: string): boolean {
    try {
        return isSignature(value);
    } catch {
        return false;
    }
}
