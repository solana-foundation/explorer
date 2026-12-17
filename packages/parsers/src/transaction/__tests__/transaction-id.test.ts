import { getBase58Decoder, SolanaError } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { gen } from '../../__tests__/gen.js';
import { fromRpcTransaction } from '../parse.js';
import {
    computeTransactionId,
    getTransactionIndexKey,
    isTransactionIndexKey,
    toTransactionIndexKey,
} from '../transaction-id.js';
import {
    base64WireResponse,
    jsonResponse,
    REFERENCE_V2_INDEX_KEY,
    REFERENCE_V2_TRANSACTION_ID,
    referenceV2Message,
    unsignedWireResponse,
    v2WireBytes,
    wireResponse,
} from './fixtures.js';

describe('computeTransactionId', () => {
    it('should compute the reference ID of the v2 message vector', () => {
        expect(computeTransactionId(referenceV2Message())).toBe(REFERENCE_V2_TRANSACTION_ID);
    });

    it.each([
        ['an empty message', new Uint8Array(), '794a539e81ca6392362871431c3db146c088f025db658ed4d7047d6f7e4cf7b8'],
        [
            'bytes 0 to 99',
            Uint8Array.from({ length: 100 }, (_, i) => i),
            'a14de2f4dc05db618d1cbcb7e247ef9cfec109242c40446040913046ab7ce418',
        ],
    ])('should compute the reference ID of %s', (_label, messageBytes, expected) => {
        expect(computeTransactionId(messageBytes)).toBe(expected);
    });
});

describe('isTransactionIndexKey', () => {
    it.each([
        ['a base58 signature', gen.signature(1)],
        ['a lowercase hex ID', REFERENCE_V2_TRANSACTION_ID],
        ['an uppercase hex ID', REFERENCE_V2_TRANSACTION_ID.toUpperCase()],
    ])('should accept %s', (_label, value) => {
        expect(isTransactionIndexKey(value)).toBe(true);
    });

    it.each([
        ['63 hex chars', REFERENCE_V2_TRANSACTION_ID.slice(1)],
        ['65 hex chars', `${REFERENCE_V2_TRANSACTION_ID}0`],
        ['a non-hex char', `g${REFERENCE_V2_TRANSACTION_ID.slice(1)}`],
        ['a 32-byte base58 string', gen.address(1)],
        [
            'a base58 string of 65 bytes',
            '6b3wJC9EDTGQTmdPWvZxPrrsKvSiadsLzGU4EtV3Gp7aohQtWiETdRzAaAK8CfCUAWV2XNHquWvzN3PUAUVE8qtR',
        ],
        ['a 63-char base58 string', '1'.repeat(63)],
        ['an 89-char base58 string', '1'.repeat(89)],
    ])('should reject %s', (_label, value) => {
        expect(isTransactionIndexKey(value)).toBe(false);
    });

    it('should return false without throwing for a char outside the base58 alphabet', () => {
        const withLowercaseL = '5xJkP9v71VQpwSxvySDX5hzjZ8vSbnsNJs3EaUSSm9hiaA2c98KlmNQxRtsFgh7Lp';

        expect(() => isTransactionIndexKey(withLowercaseL)).not.toThrow();
        expect(isTransactionIndexKey(withLowercaseL)).toBe(false);
    });
});

describe('toTransactionIndexKey', () => {
    it('should return a base58 signature unchanged', () => {
        expect(toTransactionIndexKey(gen.signature(1))).toBe(gen.signature(1));
    });

    it.each([
        ['a lowercase hex ID', REFERENCE_V2_TRANSACTION_ID],
        ['an uppercase hex ID', REFERENCE_V2_TRANSACTION_ID.toUpperCase()],
    ])('should return the index key of %s', (_label, value) => {
        expect(toTransactionIndexKey(value)).toBe(REFERENCE_V2_INDEX_KEY);
    });

    it('should return a base58 index key unchanged', () => {
        expect(toTransactionIndexKey(REFERENCE_V2_INDEX_KEY)).toBe(REFERENCE_V2_INDEX_KEY);
    });

    it('should read 64 hex digits as a hex ID before base58, as parse_index_key does', () => {
        const indexKeyBytes = new Uint8Array(64).fill(0xff).fill(0x11, 0, 32);

        expect(toTransactionIndexKey('1'.repeat(64))).toBe(getBase58Decoder().decode(indexKeyBytes));
    });

    it('should throw for an invalid value', () => {
        expect(() => toTransactionIndexKey('not-a-signature')).toThrow(SolanaError);
    });
});

describe('getTransactionIndexKey', () => {
    it('should return the index key of a v2 transaction parsed from wire bytes', () => {
        expect(getTransactionIndexKey(fromRpcTransaction(base64WireResponse(v2WireBytes())))).toBe(
            REFERENCE_V2_INDEX_KEY,
        );
    });

    it.each(['legacy', 0, 1] as const)('should return the first signature of a %s transaction', version => {
        expect(getTransactionIndexKey(fromRpcTransaction(wireResponse(version)))).toBe(gen.signature(1));
    });

    it('should return undefined for an unsigned first slot', () => {
        expect(getTransactionIndexKey(fromRpcTransaction(unsignedWireResponse(1)))).toBeUndefined();
    });

    it('should return undefined for a v2 transaction parsed from json', () => {
        expect(getTransactionIndexKey(fromRpcTransaction(jsonResponse(2)))).toBeUndefined();
    });
});
