import { getBase58Encoder, getU8Decoder, getU64Encoder } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import {
    getBincodeOptionDecoder,
    getCompactLockoutsDecoder,
    getCompactVoteStateUpdateDecoder,
    getShortVecLengthDecoder,
    getTowerSyncDecoder,
    getVarintU64Decoder,
} from '../codecs.js';
import { compactVoteStateUpdateFixtures, towerSyncFixtures } from './fixtures.js';

// Fixture data is whole instruction data: a u32 discriminant, then the payload.
const PAYLOAD_OFFSET = 4;

describe('getCompactVoteStateUpdateDecoder', () => {
    it.each(compactVoteStateUpdateFixtures.map(fixture => [fixture.name, fixture] as const))(
        'should decode %s into the RPC jsonParsed voteStateUpdate',
        (_, { data, expected }) => {
            const bytes = getBase58Encoder().encode(data);
            expect(getCompactVoteStateUpdateDecoder().read(bytes, PAYLOAD_OFFSET)).toEqual([expected, bytes.length]);
        },
    );

    it.each([
        ['a timestamp option tag of 2', timestampTagOf2(), 'Invalid option tag 2'],
        ['an aliased lockout count', aliasedLockoutCount(), 'Short vec length alias'],
    ])('should reject %s', (_, bytes, message) => {
        expect(() => getCompactVoteStateUpdateDecoder().decode(bytes)).toThrow(message);
    });
});

// The agave fixture with a timestamp, its option tag (before the i64) set to 2.
function timestampTagOf2(): Uint8Array {
    const fixture = compactVoteStateUpdateFixtures[0];
    if (!fixture) throw new Error('Missing compact update fixture');
    const bytes = new Uint8Array(getBase58Encoder().encode(fixture.data).slice(PAYLOAD_OFFSET));
    bytes[bytes.length - 9] = 2;
    return bytes;
}

// No root, a lockout count of 0 in two bytes, a zero hash, and no timestamp: valid but for the count.
function aliasedLockoutCount(): Uint8Array {
    return new Uint8Array([...new Uint8Array(8).fill(0xff), 0x80, 0x00, ...new Uint8Array(32), 0]);
}

describe('getTowerSyncDecoder', () => {
    it.each(towerSyncFixtures.map(fixture => [fixture.name, fixture] as const))(
        'should decode %s into the RPC jsonParsed towerSync',
        (_, { data, expected }) => {
            const bytes = getBase58Encoder().encode(data);
            expect(getTowerSyncDecoder().read(bytes, PAYLOAD_OFFSET)).toEqual([expected, bytes.length]);
        },
    );
});

describe('getCompactLockoutsDecoder', () => {
    it('should reject a lockout offset that takes the slot past u64::MAX', () => {
        const bytes = new Uint8Array([...getU64Encoder().encode(0xffff_ffff_ffff_fffen), 1, 2, 1]);
        expect(() => getCompactLockoutsDecoder().decode(bytes)).toThrow('Lockout slot overflows u64');
    });
});

describe('getBincodeOptionDecoder', () => {
    it('should reject an option tag other than 0 or 1', () => {
        expect(() => getBincodeOptionDecoder(getU8Decoder()).decode(new Uint8Array([2, 7]))).toThrow(
            'Invalid option tag 2',
        );
    });
});

describe('getShortVecLengthDecoder', () => {
    it.each([
        ['empty', [0x00], 0],
        ['the one-byte maximum', [0x7f], 127],
        ['the two-byte minimum', [0x80, 0x01], 128],
        ['the u16 maximum', [0xff, 0xff, 0x03], 65535],
    ])('should decode %s', (_, bytes, length) => {
        expect(getShortVecLengthDecoder().read(new Uint8Array(bytes), 0)).toEqual([length, bytes.length]);
    });

    it.each([
        ['an aliased encoding', [0x80, 0x00]],
        ['a length above u16', [0x80, 0x80, 0x04]],
    ])('should reject %s', (_, bytes) => {
        expect(() => getShortVecLengthDecoder().read(new Uint8Array(bytes), 0)).toThrow();
    });
});

describe('getVarintU64Decoder', () => {
    it.each([
        ['zero', [0x00], 0n],
        ['the one-byte maximum', [0x7f], 127n],
        ['the two-byte minimum', [0x80, 0x01], 128n],
        ['u64::MAX in ten bytes', [...Array(9).fill(0xff), 0x01], 0xffff_ffff_ffff_ffffn],
    ])('should decode %s', (_, bytes, value) => {
        expect(getVarintU64Decoder().read(new Uint8Array(bytes), 0)).toEqual([value, bytes.length]);
    });

    it.each([
        ['input that ends on a continuation byte', [0x80], 'Varint truncated'],
        ['trailing zero bytes', [0x81, 0x00], 'Varint trailing zeros'],
        ['a tenth byte with bits past u64', [...Array(9).fill(0xff), 0x02], 'Varint last byte truncated'],
        ['more than ten bytes', [...Array(10).fill(0xff), 0x01], 'Varint overflows u64'],
    ])('should reject %s', (_, bytes, message) => {
        expect(() => getVarintU64Decoder().read(new Uint8Array(bytes), 0)).toThrow(message);
    });
});
