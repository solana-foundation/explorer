import {
    createDecoder,
    type Decoder,
    fixDecoderSize,
    getArrayDecoder,
    getBase58Decoder,
    getI64Decoder,
    getShortU16Decoder,
    getShortU16Encoder,
    getStructDecoder,
    getU8Decoder,
    getU64Decoder,
    transformDecoder,
} from '@solana/kit';

const U64_MAX = 0xffff_ffff_ffff_ffffn;

export type Lockout = { confirmation_count: number; slot: number };

export type CompactLockouts = { lockouts: Lockout[]; root: number | null };

export type CompactVoteStateUpdate = CompactLockouts & { hash: string; timestamp: number | null };

export type TowerSync = CompactVoteStateUpdate & { blockId: string };

/** Bincode `Option<T>`; none decodes to `null`, which is how the RPC serialises it. */
export function getBincodeOptionDecoder<T>(item: Decoder<T>): Decoder<T | null> {
    return createDecoder({
        read(bytes, offset) {
            const [tag, next] = getU8Decoder().read(bytes, offset);
            if (tag === 0) return [null, next];
            // Bincode accepts only 0 and 1 as the option tag.
            if (tag !== 1) throw new Error(`Invalid option tag ${tag}`);
            return item.read(bytes, next);
        },
    });
}

/** solana-short-vec length; throws on a non-minimal encoding. */
export function getShortVecLengthDecoder(): Decoder<number> {
    const shortU16 = getShortU16Decoder();
    const canonical = getShortU16Encoder();
    return createDecoder({
        read(bytes, offset) {
            const [length, next] = shortU16.read(bytes, offset);
            if (next - offset !== canonical.getSizeFromValue(length)) throw new Error('Short vec length alias');
            return [length, next];
        },
    });
}

/** Unsigned LEB128 u64 that rejects the same non-canonical encodings as solana-serde-varint. */
export function getVarintU64Decoder(): Decoder<bigint> {
    return createDecoder({
        read(bytes, offset) {
            let value = 0n;
            for (let shift = 0n, index = offset; shift < 64n; shift += 7n, index++) {
                const byte = bytes[index];
                if (byte === undefined) throw new Error('Varint truncated');
                value = (value | (BigInt(byte & 0x7f) << shift)) & U64_MAX;
                if (!(byte & 0x80)) {
                    if (Number((value >> shift) & 0xffn) !== byte) throw new Error('Varint last byte truncated');
                    if (byte === 0 && (shift !== 0n || value !== 0n)) throw new Error('Varint trailing zeros');
                    return [value, index + 1];
                }
            }
            throw new Error('Varint overflows u64');
        },
    });
}

/** Compact lockouts of `CompactUpdateVoteState` and `TowerSync`, expanded to absolute slots. */
export function getCompactLockoutsDecoder(): Decoder<CompactLockouts> {
    const offsetDecoder = getStructDecoder([
        ['offset', getVarintU64Decoder()],
        ['confirmationCount', getU8Decoder()],
    ]);
    return transformDecoder(
        getStructDecoder([
            ['root', getU64Decoder()],
            ['offsets', getArrayDecoder(offsetDecoder, { size: getShortVecLengthDecoder() })],
        ]),
        ({ offsets, root }) => {
            // u64::MAX encodes a missing root; each offset counts from the previous slot, the first from the root or 0.
            const hasRoot = root !== U64_MAX;
            let slot = hasRoot ? root : 0n;
            const lockouts = offsets.map(({ confirmationCount, offset }) => {
                slot += offset;
                if (slot > U64_MAX) throw new Error('Lockout slot overflows u64');
                return { confirmation_count: confirmationCount, slot: toNumber(slot) };
            });
            return { lockouts, root: hasRoot ? toNumber(root) : null };
        },
    );
}

export function getCompactVoteStateUpdateDecoder(): Decoder<CompactVoteStateUpdate> {
    return transformDecoder(
        getStructDecoder([
            ['tower', getCompactLockoutsDecoder()],
            ['hash', getHashDecoder()],
            ['timestamp', getBincodeOptionDecoder(transformDecoder(getI64Decoder(), toNumber))],
        ]),
        ({ hash, timestamp, tower }) => ({ ...tower, hash, timestamp }),
    );
}

export function getTowerSyncDecoder(): Decoder<TowerSync> {
    return transformDecoder(
        getStructDecoder([
            ['update', getCompactVoteStateUpdateDecoder()],
            ['blockId', getHashDecoder()],
        ]),
        ({ blockId, update }) => ({ ...update, blockId }),
    );
}

function getHashDecoder(): Decoder<string> {
    return fixDecoderSize(getBase58Decoder(), 32);
}

// Meets the app's number() vote schemas in decode-instruction-vote instruction-types; values past 2^53 round.
function toNumber(value: bigint): number {
    return Number(value);
}
