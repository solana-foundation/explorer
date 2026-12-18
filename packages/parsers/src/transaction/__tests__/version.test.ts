import { describe, expect, it } from 'vitest';

import { MalformedTransactionError, UnsupportedTransactionVersionError } from '../errors.js';
import {
    isV1MessageBytes,
    MAX_PARSED_TRANSACTION_VERSION,
    normalizeVersion,
    toV1MessageBytes,
    toV2MessageBytes,
} from '../version.js';

describe('isV1MessageBytes', () => {
    it('should report true for the v1 prefix', () => {
        expect(isV1MessageBytes(new Uint8Array([0x81, 0x00]))).toBe(true);
    });

    it('should report false for a v0 message, whose prefix is 0x80', () => {
        expect(isV1MessageBytes(new Uint8Array([0x80, 0x00]))).toBe(false);
    });

    it('should report false for a legacy message, which opens with its signer count', () => {
        expect(isV1MessageBytes(new Uint8Array([0x01, 0x00]))).toBe(false);
    });

    it('should report false for empty bytes', () => {
        expect(isV1MessageBytes(new Uint8Array())).toBe(false);
    });
});

describe('MAX_PARSED_TRANSACTION_VERSION', () => {
    it('should be 2, the newest version the parser reads', () => {
        expect(MAX_PARSED_TRANSACTION_VERSION).toBe(2);
        expect(normalizeVersion(MAX_PARSED_TRANSACTION_VERSION)).toBe(2);
    });
});

describe('toV1MessageBytes', () => {
    it('should set byte 0 to 0x81 in a copy', () => {
        const bytes = new Uint8Array([0x82, 0x01]);

        expect(toV1MessageBytes(bytes)).toEqual(new Uint8Array([0x81, 0x01]));
        expect(bytes).toEqual(new Uint8Array([0x82, 0x01]));
    });

    it.each([
        ['v1', [0x81, 0x01]],
        ['empty', []],
    ])('should reject bytes that are not v2: %s', (_label, bytes) => {
        expect(() => toV1MessageBytes(new Uint8Array(bytes))).toThrow(MalformedTransactionError);
    });
});

describe('normalizeVersion', () => {
    it.each([
        ['legacy', 'legacy'],
        [0, 0],
        [1, 1],
        [2, 2],
        [0n, 0],
        [1n, 1],
        [2n, 2],
    ] as const)('should accept %s', (version, expected) => {
        expect(normalizeVersion(version)).toBe(expected);
    });

    it.each([3, 3n, undefined])('should reject %s', version => {
        expect(() => normalizeVersion(version)).toThrow(UnsupportedTransactionVersionError);
    });

    it('should reject a null version', () => {
        // eslint-disable-next-line unicorn/no-null -- null stands for a response with no `version` field
        expect(() => normalizeVersion(null)).toThrow(UnsupportedTransactionVersionError);
    });
});

describe('toV2MessageBytes', () => {
    it('should return a copy of v1 bytes with the v2 version byte', () => {
        const v1Bytes = new Uint8Array([0x81, 0x01]);

        expect(toV2MessageBytes(v1Bytes)).toEqual(new Uint8Array([0x82, 0x01]));
        expect(v1Bytes).toEqual(new Uint8Array([0x81, 0x01]));
    });
});
