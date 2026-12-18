import {
    getCompiledTransactionMessageDecoder,
    getCompiledTransactionMessageEncoder,
    getTransactionDecoder,
    TRANSACTION_CONFIG_COMPUTE_UNIT_LIMIT_BIT_MASK,
} from '@solana/kit';
import { describe, expect, it } from 'vitest';

import {
    InvalidTransactionConfigError,
    MalformedTransactionError,
    UnsupportedTransactionVersionError,
} from '../errors.js';
import { transactionWireSize } from '../size.js';
import {
    decodeCompiledMessage,
    decodeTransactionMessage,
    decodeWireTransaction,
    encodeUnsignedWireTransaction,
} from '../wire.js';
import {
    ED25519_SIGNATURE,
    ed25519Entry,
    edgenetMixedV2Message,
    edgenetMlDsa44V2Message,
    legacyTransaction,
    ML_DSA_44_SIGNATURE,
    mlDsa44Entry,
    referenceV2Message,
    twoSignerV2Message,
    v0Transaction,
    v1MessageBytesWithHalfSetPriorityFeeMask,
    v1Transaction,
    v2WireBytes,
    wireBytes,
} from './fixtures.js';

describe('decodeWireTransaction', () => {
    it.each(['legacy', 0, 1] as const)(
        'should decode %s wire bytes to the message, message bytes and signatures kit decodes',
        version => {
            const bytes = wireBytes(version);
            const { messageBytes } = getTransactionDecoder().decode(bytes);

            expect(decodeWireTransaction(bytes)).toEqual({
                compiledMessage: getCompiledTransactionMessageDecoder().decode(messageBytes),
                messageBytes: new Uint8Array(messageBytes),
                signatures: [ED25519_SIGNATURE],
                version,
            });
        },
    );

    it('should decode v2 wire bytes as a v1 compiled message with version 2', () => {
        const decoded = decodeWireTransaction(v2WireBytes());

        expect(decoded.version).toBe(2);
        expect(decoded.compiledMessage).toMatchObject({
            configMask: TRANSACTION_CONFIG_COMPUTE_UNIT_LIMIT_BIT_MASK,
            header: { numSignerAccounts: 1 },
            version: 1,
        });
        expect(decoded.signatures).toEqual([ED25519_SIGNATURE]);
    });

    it('should keep the 0x82 version byte in the v2 message bytes', () => {
        expect(decodeWireTransaction(v2WireBytes()).messageBytes).toEqual(referenceV2Message());
    });

    it('should decode a v2 signer of each scheme in signer order', () => {
        const bytes = v2WireBytes([mlDsa44Entry(), ed25519Entry()], twoSignerV2Message());

        expect(decodeWireTransaction(bytes).signatures).toEqual([ML_DSA_44_SIGNATURE, ED25519_SIGNATURE]);
    });

    it('should reject v2 wire bytes with trailing data', () => {
        const bytes = new Uint8Array([...v2WireBytes(), 0]);

        expect(() => decodeWireTransaction(bytes)).toThrow('Found 1 bytes after the last typed signature.');
    });

    it('should reject v2 wire bytes cut short by one byte', () => {
        expect(() => decodeWireTransaction(v2WireBytes().slice(0, -1))).toThrow(MalformedTransactionError);
    });

    it('should reject a v2 message that sets only one of the two priority fee mask bits', () => {
        const messageBytes = v1MessageBytesWithHalfSetPriorityFeeMask();
        messageBytes[0] = 0x82;

        expect(() => decodeWireTransaction(v2WireBytes([ed25519Entry()], messageBytes))).toThrow(
            InvalidTransactionConfigError,
        );
    });
});

describe('decodeCompiledMessage', () => {
    it.each([
        ['legacy', legacyTransaction],
        ['v0', v0Transaction],
        ['v1', v1Transaction],
    ] as const)('should decode %s message bytes into a message that encodes back to them', (_label, fixture) => {
        const messageBytes = fixture.messageBytes();

        expect(getCompiledTransactionMessageEncoder().encode(decodeCompiledMessage(messageBytes))).toEqual(
            messageBytes,
        );
    });

    it('should ignore bytes past the end of the message', () => {
        const messageBytes = v1Transaction.messageBytes();

        expect(decodeCompiledMessage(new Uint8Array([...messageBytes, 0x00]))).toEqual(
            decodeCompiledMessage(messageBytes),
        );
    });

    it('should reject message bytes of an unknown version', () => {
        const bytes = v1Transaction.messageBytes();
        bytes[0] = 0x82;

        expect(() => decodeCompiledMessage(bytes)).toThrow(UnsupportedTransactionVersionError);
    });

    it('should reject v1 message bytes that set only one of the two priority fee mask bits', () => {
        expect(() => decodeCompiledMessage(v1MessageBytesWithHalfSetPriorityFeeMask())).toThrow(
            InvalidTransactionConfigError,
        );
    });

    it('should reject bytes that do not decode', () => {
        expect(() => decodeCompiledMessage(new Uint8Array([]))).toThrow(MalformedTransactionError);
    });
});

describe('decodeTransactionMessage', () => {
    it.each([
        ['legacy', legacyTransaction],
        ['v0', v0Transaction],
        ['v1', v1Transaction],
    ] as const)('should decode %s message bytes and keep them', (_label, fixture) => {
        const messageBytes = fixture.messageBytes();

        expect(decodeTransactionMessage(messageBytes)).toEqual({
            compiledMessage: decodeCompiledMessage(messageBytes),
            messageBytes,
            version: fixture.compiled().version,
        });
    });

    it('should decode a v2 message as a v1 compiled message with version 2 and keep byte 0x82', () => {
        const messageBytes = edgenetMixedV2Message();
        const decoded = decodeTransactionMessage(messageBytes);

        expect(decoded.compiledMessage.version).toBe(1);
        expect(decoded.messageBytes).toEqual(messageBytes);
        expect(decoded.version).toBe(2);
    });

    it.each([
        ['v1', v1Transaction.messageBytes()],
        ['v2', edgenetMixedV2Message()],
    ] as const)('should drop bytes past the end of a %s message', (_label, messageBytes) => {
        expect(decodeTransactionMessage(new Uint8Array([...messageBytes, 0x00])).messageBytes).toEqual(messageBytes);
    });
});

describe('encodeUnsignedWireTransaction', () => {
    it.each([
        ['legacy', legacyTransaction],
        ['v0', v0Transaction],
        ['v1', v1Transaction],
    ] as const)('should encode %s message bytes into wire bytes with no signature', (_label, fixture) => {
        const messageBytes = fixture.messageBytes();
        const unsignedWireBytes = encodeUnsignedWireTransaction(messageBytes);
        const decoded = decodeWireTransaction(unsignedWireBytes);

        expect(decoded.messageBytes).toEqual(messageBytes);
        expect(decoded.signatures).toEqual([undefined]);
        expect(unsignedWireBytes).toHaveLength(transactionWireSize(messageBytes));
    });

    it.each([
        ['an Ed25519 and an ML-DSA-44 signer', edgenetMixedV2Message(), 2],
        ['one ML-DSA-44 signer', edgenetMlDsa44V2Message(), 1],
    ] as const)(
        'should append one Ed25519 entry of zeros per signer to a v2 message with %s',
        (_label, messageBytes, signersCount) => {
            expect(encodeUnsignedWireTransaction(messageBytes)).toEqual(
                new Uint8Array([...messageBytes, ...new Uint8Array(65 * signersCount)]),
            );
        },
    );

    it('should drop bytes past the end of a v2 message', () => {
        const messageBytes = edgenetMixedV2Message();

        expect(encodeUnsignedWireTransaction(new Uint8Array([...messageBytes, 0x00]))).toEqual(
            encodeUnsignedWireTransaction(messageBytes),
        );
    });
});
