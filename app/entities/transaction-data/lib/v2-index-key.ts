// TODO(HOO-3218): move to @explorer/parsers/transaction once SIMD-0759 stabilises.
import { getBase58Encoder } from '@solana/kit';

const INDEX_KEY_BYTES = 64;
const TRANSACTION_ID_BYTES = 32;
const INDEX_KEY_PADDING = 0xff;

/** True for a base58 v2 index key: a 32-byte ID, then 32 bytes of 0xff. Never throws. */
export function isV2IndexKey(value: string): boolean {
    let bytes: Uint8Array;
    try {
        bytes = new Uint8Array(getBase58Encoder().encode(value));
    } catch {
        return false;
    }
    return bytes.length === INDEX_KEY_BYTES && bytes.subarray(TRANSACTION_ID_BYTES).every(b => b === INDEX_KEY_PADDING);
}
