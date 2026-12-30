import { beforeEach, describe, expect, it, vi } from 'vitest';

import { gen } from '../../__tests__/gen.js';
import { createTransactionInspector } from '../inspect-transaction.js';

const rpc = vi.hoisted(() => ({ fetchSignatureStatus: vi.fn(), fetchTransaction: vi.fn() }));
const idl = vi.hoisted(() => ({ client: null as unknown, failure: undefined as string | undefined }));

vi.mock('../../rpc/rpc.js', () => ({ createRpcClient: () => rpc }));
vi.mock('../../enrichments/idl-clients.js', () => ({
    createIdlClientResolver:
        (_endpoints: unknown, _logger: unknown, onFailure: (failure: string) => void) => async () => {
            if (idl.failure) onFailure(idl.failure);
            return idl.client;
        },
}));

const SIGNATURE = '5DUyKAoiJK1teBs1d3UGX2W1q3TdoUndiV2s5SEoTmdDbKdQ3C3QDT2g4UKEubUpG7foypAmZoXPXKdooPrWnhoB';
const SIGNER = gen.address(1);
const PROGRAM = gen.address(2);
const ENDPOINTS = { devnet: 'https://d', 'mainnet-beta': 'https://m', testnet: 'https://t' };

const PROBE = {
    blockTime: 456,
    meta: { err: null, fee: 5000, postBalances: [994_000, 2_000, 7], preBalances: [1_000_000, 1_000, 3] },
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

describe('createTransactionInspector', () => {
    beforeEach(() => {
        idl.client = null;
        idl.failure = undefined;
        rpc.fetchTransaction.mockResolvedValue(PROBE);
        rpc.fetchSignatureStatus.mockResolvedValue({ value: { confirmationStatus: 'finalized', confirmations: null } });
    });

    it('should decode an instruction with the fallback of the host app', async () => {
        const decodeInstructionFallback = vi.fn(() => ({ info: { lamports: 1 }, type: 'transfer' }));
        const inspectTransaction = createTransactionInspector({ decodeInstructionFallback, rpcEndpoints: ENDPOINTS });

        const inspected = await inspectTransaction(SIGNATURE, 'mainnet-beta');

        expect(inspected?.payload.entity.instructions[0]?.decoded).toMatchObject({ type: 'transfer' });
        expect(inspected?.balanceChanges).toHaveLength(2);
        expect(rpc.fetchTransaction).toHaveBeenCalledWith(SIGNATURE, 'mainnet-beta');
    });

    it('should report a failed signature status fetch and still return the transaction', async () => {
        const logger = { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() };
        rpc.fetchSignatureStatus.mockRejectedValue(new Error('status unavailable'));

        const inspected = await createTransactionInspector({ logger, rpcEndpoints: ENDPOINTS })(
            SIGNATURE,
            'mainnet-beta',
        );

        expect(inspected).toMatchObject({ hasSignatureStatus: false });
        expect(logger.warn).toHaveBeenCalledTimes(1);
    });

    it('should tell a failed IDL fetch from an unreadable IDL, for the transaction that needed it only', async () => {
        const inspectTransaction = createTransactionInspector({ rpcEndpoints: ENDPOINTS });

        idl.failure = 'unavailable';
        expect(await inspectTransaction(SIGNATURE, 'mainnet-beta')).toMatchObject({
            hasIdlFailure: true,
            hasUnreadableIdl: false,
        });

        idl.failure = 'unreadable';
        expect(await inspectTransaction(SIGNATURE, 'mainnet-beta')).toMatchObject({
            hasIdlFailure: false,
            hasUnreadableIdl: true,
        });
    });

    it('should return the names in the IDL of a program whose instruction did not decode', async () => {
        idl.client = { decodeInstruction: () => ({ errors: [], kind: 'unknown' }), programName: () => 'Bubblegum' };

        const inspected = await createTransactionInspector({ rpcEndpoints: ENDPOINTS })(SIGNATURE, 'mainnet-beta');

        expect(inspected?.payload.entity.instructions[0]).not.toHaveProperty('decoded');
        expect(inspected?.idlNames.get(PROGRAM)?.programName()).toBe('Bubblegum');
    });

    it('should reject with the cluster for an endpoint of that cluster that is not a URL', async () => {
        const inspectTransaction = createTransactionInspector({
            rpcEndpoints: { ...ENDPOINTS, 'mainnet-beta': 'https//m/?api-key=SECRET' },
        });

        await expect(inspectTransaction(SIGNATURE, 'mainnet-beta')).rejects.toThrow(/rpcEndpoints\[mainnet-beta\]/);
    });

    it('should read a mainnet transaction when the endpoint of another cluster is empty', async () => {
        const inspected = await createTransactionInspector({ rpcEndpoints: { ...ENDPOINTS, devnet: '' } })(
            SIGNATURE,
            'mainnet-beta',
        );

        expect(inspected).toMatchObject({ hasSignatureStatus: true });
    });
});
