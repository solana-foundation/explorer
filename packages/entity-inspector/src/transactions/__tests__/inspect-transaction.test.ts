import { describe, expect, it, vi } from 'vitest';

import { handleInspectEntity } from '../../mcp/tools/inspect-entity.js';
import { inspectTransaction, type TransactionInspectorDependencies } from '../inspect-transaction.js';

const SIGNATURE = '5DUyKAoiJK1teBs1d3UGX2W1q3TdoUndiV2s5SEoTmdDbKdQ3C3QDT2g4UKEubUpG7foypAmZoXPXKdooPrWnhoB';
const SIGNER = '9noXzpXnkyEcKF3AeXqUHTdR59V5uvrRBUZ9bwfQwxNq';
const PROGRAM = 'GsbwXfJraMomNxBcpR3DBr9yoWR2PmN93PEaYJz7MSTN';

const PROBE = {
    blockTime: 456,
    meta: { err: null, fee: 5000, postBalances: [994_000, 2_000], preBalances: [1_000_000, 1_000] },
    slot: 123,
    transaction: {
        message: {
            accountKeys: [SIGNER, PROGRAM],
            header: { numReadonlySignedAccounts: 0, numReadonlyUnsignedAccounts: 1, numRequiredSignatures: 1 },
            instructions: [{ accounts: [0], data: '3Bxs', programIdIndex: 1 }],
            recentBlockhash: 'GHtXQBbU',
        },
    },
    version: 'legacy',
};

function dependencies(probe: unknown): TransactionInspectorDependencies {
    return {
        fetchSignatureStatus: vi
            .fn()
            .mockResolvedValue({ value: { confirmationStatus: 'finalized', confirmations: null } }),
        fetchTransaction: vi.fn().mockResolvedValue(probe),
        logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
    };
}

describe('inspectTransaction', () => {
    it('should return the balance changes next to the payload', async () => {
        const inspected = await inspectTransaction(SIGNATURE, 'mainnet-beta', dependencies(PROBE));

        expect(inspected?.balanceChanges).toEqual([
            { account: SIGNER, asset: 'sol', delta: '-0.000001' },
            { account: PROGRAM, asset: 'sol', delta: '0.000001' },
        ]);
        expect(inspected?.payload.entity).toMatchObject({ confirmation_status: 'finalized', fee_lamports: 5000 });
    });

    it.each([
        ['both lists are present and empty', { ...PROBE.meta, postTokenBalances: [], preTokenBalances: [] }, true],
        ['the pre list is null', { ...PROBE.meta, postTokenBalances: [], preTokenBalances: null }, false],
        ['the post list is absent', { ...PROBE.meta, preTokenBalances: [] }, false],
        ['the meta is null', null, false],
    ])('should report whether the RPC gave the token balances when %s', async (_case, meta, hasTokenBalances) => {
        const inspected = await inspectTransaction(SIGNATURE, 'mainnet-beta', dependencies({ ...PROBE, meta }));

        expect(inspected).toMatchObject({ hasTokenBalances });
    });

    it('should resolve null when the cluster has no finalized transaction for the signature', async () => {
        expect(await inspectTransaction(SIGNATURE, 'mainnet-beta', dependencies(null))).toBeNull();
    });

    it('should keep the balance changes out of the MCP tool result', async () => {
        const result = await handleInspectEntity(
            { identifier: SIGNATURE },
            { ...dependencies(PROBE), fetchAccountInfo: vi.fn(), fetchAsset: vi.fn() },
        );

        expect(result.isError).toBe(false);
        expect(JSON.stringify(result)).not.toMatch(/balance/i);
    });
});
