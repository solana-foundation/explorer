import {
    getCompiledTransactionMessageDecoder,
    getTransactionDecoder,
    TRANSACTION_CONFIG_COMPUTE_UNIT_LIMIT_BIT_MASK,
} from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { InvalidTransactionConfigError, MalformedTransactionError } from '../errors.js';
import { decodeWireTransaction } from '../wire.js';
import {
    ED25519_SIGNATURE,
    ed25519Entry,
    ML_DSA_44_SIGNATURE,
    mlDsa44Entry,
    referenceV2Message,
    twoSignerV2Message,
    v1MessageBytesWithHalfSetPriorityFeeMask,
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
