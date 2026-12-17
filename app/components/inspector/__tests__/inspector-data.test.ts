import { SIGNATURE_SCHEME, typedSignatureToBase58 } from '@explorer/parsers/transaction';
import { VersionedMessage } from '@solana/web3.js';
import { describe, expect, test } from 'vitest';

import { EDGENET_MIXED_V2_TRANSACTION } from '@/app/entities/transaction-data/__fixtures__/ml-dsa-44';
import {
    createV0LookupTableTransactionBytes,
    createV1TransactionBytes,
    createWeb3TransactionBytes,
} from '@/app/entities/transaction-data/__fixtures__/wire-transactions';
import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';

import { decodeInspectorMessage, readUrlSignatures, readV1ResourceLimits } from '../inspector-data';

const V1_READONLY_SIGNER_COUNT_OFFSET = 2;
const EDGENET_MIXED_V2_MESSAGE = EDGENET_MIXED_V2_TRANSACTION.slice(0, 196);

describe('decodeInspectorMessage', () => {
    test.each([
        { label: 'legacy', wireBytes: () => createWeb3TransactionBytes('legacy') },
        { label: 'v0 with lookups', wireBytes: createV0LookupTableTransactionBytes },
        { label: 'v1', wireBytes: () => createV1TransactionBytes({ computeUnitLimit: 300_000 }) },
    ])('should keep the bytes of a canonical $label message', ({ wireBytes }) => {
        const { messageBytes } = parseTransactionBytes(wireBytes());

        expect(decodeInspectorMessage(messageBytes).rawMessage).toEqual(messageBytes);
    });

    test('should drop bytes past the end of the message', () => {
        const { messageBytes } = parseTransactionBytes(createWeb3TransactionBytes('legacy'));

        const { message, rawMessage } = decodeInspectorMessage(new Uint8Array([...messageBytes, 1, 2, 3]));

        expect(rawMessage).toEqual(messageBytes);
        expect(message).toEqual(VersionedMessage.deserialize(messageBytes));
    });

    test('should encode a padded account count in its shortest form', () => {
        const { messageBytes } = parseTransactionBytes(createWeb3TransactionBytes('legacy'));
        const accountsCount = VersionedMessage.deserialize(messageBytes).staticAccountKeys.length;
        const paddedBytes = new Uint8Array([
            ...messageBytes.subarray(0, 3),
            accountsCount | 0x80,
            0x00,
            ...messageBytes.subarray(4),
        ]);

        expect(decodeInspectorMessage(paddedBytes).rawMessage).toEqual(messageBytes);
    });

    test('should keep byte 0x82 of a v2 message and give the cards a v1 web3.js view of it', () => {
        const { message, rawMessage } = decodeInspectorMessage(EDGENET_MIXED_V2_MESSAGE);

        expect(rawMessage).toEqual(EDGENET_MIXED_V2_MESSAGE);
        expect(message.version).toBe(1);
        expect(message.staticAccountKeys.slice(0, 2).map(key => key.toBase58())).toEqual([
            '51myzHyaoigxGRwt1PDRpJA83EUpSPngpb8Ls7ndARq6',
            'HBunkKwRDusSknvY1rn74MDK7j1SYZbo9ciTRroshtTY',
        ]);
    });
});

describe('readUrlSignatures', () => {
    test('should read the RPC strings of a v2 transaction back into its typed entries', () => {
        const { signatures = [] } = parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION);
        const values = signatures.map(entry => entry && typedSignatureToBase58(entry));

        expect(readUrlSignatures(values, EDGENET_MIXED_V2_MESSAGE)).toEqual(signatures);
    });

    test('should keep a malformed legacy string so the card can show it as Invalid', () => {
        const { messageBytes } = parseTransactionBytes(createWeb3TransactionBytes('legacy'));

        expect(readUrlSignatures(['abc', undefined], messageBytes)).toEqual([
            { scheme: SIGNATURE_SCHEME.ed25519, signature: 'abc' },
            undefined,
        ]);
    });

    test('should throw for a v2 string that is neither an Ed25519 signature nor an ML-DSA-44 entry', () => {
        expect(() => readUrlSignatures(['abc'], EDGENET_MIXED_V2_MESSAGE)).toThrow();
    });
});

describe('readV1ResourceLimits', () => {
    test('should return no limits for a legacy message', () => {
        const { messageBytes } = parseTransactionBytes(createWeb3TransactionBytes('legacy'));

        expect(readV1ResourceLimits(messageBytes)).toEqual({ limits: undefined });
    });

    test('should return the limits of a v1 message', () => {
        const { messageBytes } = parseTransactionBytes(createV1TransactionBytes({ computeUnitLimit: 300_000 }));

        expect(readV1ResourceLimits(messageBytes)).toEqual({
            limits: expect.objectContaining({ computeUnitLimit: 300_000 }),
        });
    });

    test('should return the limits of a v2 message', () => {
        expect(readV1ResourceLimits(EDGENET_MIXED_V2_MESSAGE)).toEqual({
            limits: expect.objectContaining({ computeUnitLimit: 10_000 }),
        });
    });

    test('should return the cause when the v1 header is invalid', () => {
        const { messageBytes } = parseTransactionBytes(createV1TransactionBytes({ computeUnitLimit: 300_000 }));
        messageBytes[V1_READONLY_SIGNER_COUNT_OFFSET] = 1;

        expect(readV1ResourceLimits(messageBytes)).toEqual({ cause: expect.any(Error) });
    });
});
