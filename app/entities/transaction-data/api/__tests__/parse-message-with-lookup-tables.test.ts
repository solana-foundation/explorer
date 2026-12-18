import { gen } from '@__fixtures__/gen';
import { createV0MessageBytes } from '@__fixtures__/transaction-message';
import { UnsupportedTransactionVersionError } from '@explorer/parsers/transaction';
import { AccountRole, address } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { mockLookupTableRpc } from '@/app/__tests__/mock-rpc';
import { encodeLookupTableData, lookupTableAccountInfo } from '@/app/fixtures/address-lookup-tables';
import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';

import { EDGENET_MIXED_V2_TRANSACTION } from '../../__fixtures__/ml-dsa-44';
import { createV1TransactionBytes, createWeb3TransactionBytes, FEE_PAYER } from '../../__fixtures__/wire-transactions';
import { parseMessageWithLookupTables } from '../parse-message-with-lookup-tables';

const TABLE = address(gen.address(21));
const PROGRAM = address(gen.address(22));
const OTHER = address(gen.address(23));
const LOADED = address(gen.address(24));
const UNSUPPORTED_VERSION_PREFIX = 0x83;

describe('parseMessageWithLookupTables', () => {
    it.each([
        { transactionBytes: createWeb3TransactionBytes('legacy'), version: 'legacy' as const },
        { transactionBytes: createV1TransactionBytes({}), version: 1 as const },
    ])('should parse a $version message without calling the RPC', async ({ transactionBytes, version }) => {
        const rpc = mockLookupTableRpc([]);
        const { messageBytes } = parseTransactionBytes(transactionBytes);

        const { compiled, transaction } = await parseMessageWithLookupTables(rpc, messageBytes);

        expect(compiled.version).toBe(version);
        expect(transaction.version).toBe(version);
        expect(transaction.accounts[0]?.address).toBe(FEE_PAYER);
        expect(rpc.getMultipleAccounts).not.toHaveBeenCalled();
    });

    it('should parse a v2 message as version 2 from its v1 compiled message', async () => {
        const rpc = mockLookupTableRpc([]);
        const { messageBytes } = parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION);

        const { compiled, transaction } = await parseMessageWithLookupTables(rpc, messageBytes);

        expect(compiled.version).toBe(1);
        expect(transaction.version).toBe(2);
        expect(rpc.getMultipleAccounts).not.toHaveBeenCalled();
    });

    it.each([
        { label: 'legacy', transactionBytes: createWeb3TransactionBytes('legacy'), version: 'legacy' as const },
        { label: 'v2', transactionBytes: EDGENET_MIXED_V2_TRANSACTION, version: 2 as const },
    ])('should ignore bytes past the end of a $label message', async ({ transactionBytes, version }) => {
        const { messageBytes } = parseTransactionBytes(transactionBytes);

        const { transaction } = await parseMessageWithLookupTables(
            mockLookupTableRpc([]),
            new Uint8Array([...messageBytes, 0xff, 0xff]),
        );

        expect(transaction.version).toBe(version);
    });

    it('should add the addresses a v0 message loads from its lookup tables to its accounts', async () => {
        const rpc = mockLookupTableRpc([lookupTableAccountInfo(encodeLookupTableData([OTHER, LOADED]))]);
        const messageBytes = createV0MessageBytes({
            feePayer: FEE_PAYER,
            instructions: {
                accounts: [{ address: LOADED, role: AccountRole.WRITABLE }],
                data: new Uint8Array([1]),
                programAddress: PROGRAM,
            },
            lookupTables: { [TABLE]: [OTHER, LOADED] },
        });

        const { transaction } = await parseMessageWithLookupTables(rpc, messageBytes);

        expect(transaction.accounts).toContainEqual({
            address: LOADED,
            lookupTableAddress: TABLE,
            signer: false,
            source: 'lookupTable',
            writable: true,
        });
    });

    it('should reject message bytes of an unknown version with a typed error', async () => {
        const rpc = mockLookupTableRpc([]);
        const { messageBytes } = parseTransactionBytes(createV1TransactionBytes({}));
        messageBytes[0] = UNSUPPORTED_VERSION_PREFIX;

        await expect(parseMessageWithLookupTables(rpc, messageBytes)).rejects.toThrow(
            UnsupportedTransactionVersionError,
        );
    });
});
