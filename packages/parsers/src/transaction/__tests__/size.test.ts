import {
    type CompiledTransactionMessage,
    getTransactionEncoder,
    LEGACY_TRANSACTION_SIZE_LIMIT,
    type SignatureBytes,
    type Transaction,
    V1_TRANSACTION_SIZE_LIMIT,
} from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { fromRpcTransaction } from '../parse.js';
import { SIMD_0742_V1_TRANSACTION_SIZE_LIMIT, transactionSizeLimit, transactionWireSize } from '../size.js';
import {
    base64WireResponse,
    legacyTransaction,
    transactionWithSigners,
    v0Transaction,
    v1Transaction,
    v2WireBytes,
} from './fixtures.js';

type MessageParts = { compiled: CompiledTransactionMessage; messageBytes: Uint8Array };

function partsOf(fixture: {
    compiled: () => CompiledTransactionMessage;
    messageBytes: () => Uint8Array;
}): MessageParts {
    return { compiled: fixture.compiled(), messageBytes: fixture.messageBytes() };
}

function encodedWireLength({ compiled, messageBytes }: MessageParts): number {
    const signers = compiled.staticAccounts.slice(0, compiled.header.numSignerAccounts);
    const signatures = Object.fromEntries(signers.map(signer => [signer, new Uint8Array(64) as SignatureBytes]));

    return getTransactionEncoder().encode({
        messageBytes: messageBytes as unknown as Transaction['messageBytes'],
        signatures,
    }).length;
}

describe('transactionSizeLimit', () => {
    const SIMD_0742_INACTIVE = { isSimd0742Active: false };
    const SIMD_0742_ACTIVE = { isSimd0742Active: true };

    it.each([
        ['legacy', 'legacy', legacyTransaction, LEGACY_TRANSACTION_SIZE_LIMIT],
        ['legacy', 'v0', v0Transaction, LEGACY_TRANSACTION_SIZE_LIMIT],
        ['v1', 'v1', v1Transaction, V1_TRANSACTION_SIZE_LIMIT],
    ] as const)('should return the %s limit for a %s transaction', (_limit, _version, fixture, expected) => {
        expect(transactionSizeLimit(fixture(), SIMD_0742_INACTIVE)).toBe(expected);
    });

    it('should return the v1 limit for a v2 transaction', () => {
        expect(transactionSizeLimit(fromRpcTransaction(base64WireResponse(v2WireBytes())), SIMD_0742_INACTIVE)).toBe(
            V1_TRANSACTION_SIZE_LIMIT,
        );
    });

    it.each([
        ['v1', 'v2', [0x82, 0x00], V1_TRANSACTION_SIZE_LIMIT],
        ['v1', 'v1', [0x81, 0x00], V1_TRANSACTION_SIZE_LIMIT],
        ['legacy', 'v0', [0x80, 0x00], LEGACY_TRANSACTION_SIZE_LIMIT],
        ['legacy', 'single-signer legacy', [0x01, 0x00], LEGACY_TRANSACTION_SIZE_LIMIT],
    ] as const)('should return the %s limit for %s message bytes', (_limit, _version, bytes, expected) => {
        expect(transactionSizeLimit(new Uint8Array(bytes), SIMD_0742_INACTIVE)).toBe(expected);
    });

    it('should return the v1 limit for a v1 compiled message', () => {
        expect(transactionSizeLimit(v1Transaction.compiled(), SIMD_0742_INACTIVE)).toBe(V1_TRANSACTION_SIZE_LIMIT);
    });

    it.each([
        ['SIMD-0742', 'v1', v1Transaction, SIMD_0742_V1_TRANSACTION_SIZE_LIMIT],
        ['legacy', 'legacy', legacyTransaction, LEGACY_TRANSACTION_SIZE_LIMIT],
        ['legacy', 'v0', v0Transaction, LEGACY_TRANSACTION_SIZE_LIMIT],
    ] as const)(
        'should return the %s limit for a %s transaction when SIMD-0742 is active',
        (_limit, _version, fixture, expected) => {
            expect(transactionSizeLimit(fixture(), SIMD_0742_ACTIVE)).toBe(expected);
        },
    );

    it('should return the SIMD-0742 limit for a v2 transaction', () => {
        expect(transactionSizeLimit(fromRpcTransaction(base64WireResponse(v2WireBytes())), SIMD_0742_ACTIVE)).toBe(
            SIMD_0742_V1_TRANSACTION_SIZE_LIMIT,
        );
    });

    it.each([
        ['v2', [0x82, 0x00], SIMD_0742_V1_TRANSACTION_SIZE_LIMIT],
        ['v1', [0x81, 0x00], SIMD_0742_V1_TRANSACTION_SIZE_LIMIT],
        ['v0', [0x80, 0x00], LEGACY_TRANSACTION_SIZE_LIMIT],
    ] as const)('should apply SIMD-0742 to %s message bytes by version', (_version, bytes, expected) => {
        expect(transactionSizeLimit(new Uint8Array(bytes), SIMD_0742_ACTIVE)).toBe(expected);
    });
});

describe('transactionWireSize', () => {
    it.each([
        ['legacy', partsOf(legacyTransaction)],
        ['v0', partsOf(v0Transaction)],
        ['v1', partsOf(v1Transaction)],
        ['two-signer legacy', transactionWithSigners('legacy', 2)],
        ['127-signer v0', transactionWithSigners(0, 127)],
        ['128-signer v0', transactionWithSigners(0, 128)],
    ] as const)('should match the encoded wire length of a %s transaction', (_label, parts) => {
        expect(transactionWireSize(parts.messageBytes)).toBe(encodedWireLength(parts));
    });
});
