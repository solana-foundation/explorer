import { VersionedMessage } from '@solana/web3.js';
import { describe, expect, test } from 'vitest';

import {
    createV0LookupTableTransactionBytes,
    createV1TransactionBytes,
    createWeb3TransactionBytes,
} from '@/app/entities/transaction-data/__fixtures__/wire-transactions';
import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';

import { decodeInspectorMessage } from '../inspector-data';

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
});
