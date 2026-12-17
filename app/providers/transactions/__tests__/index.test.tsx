import { DEFAULT_SIGNATURE } from '@__fixtures__/gen';
import { V2_INDEX_KEY, V2_TRANSACTION_ID } from '@entities/transaction-data/__fixtures__/wire-transactions';
import { type Dispatch, FetchStatus } from '@providers/cache';
import { Cluster } from '@utils/cluster';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { lastDispatch, rpcStub } from '@/app/__tests__/mock-rpc';

import { fetchTransactionStatus, type TransactionStatus } from '../index';

const MOCK_URL = 'https://api.mainnet-beta.solana.com';

const getSignatureStatuses = vi.fn();
const getRpc = vi.fn((_url: string) => rpcStub({ getSignatureStatuses }));
vi.mock('@/app/entities/cluster/api/get-rpc', () => ({
    getRpc: (...args: [string]) => getRpc(...args),
}));

function status(overrides: Record<string, unknown> = {}) {
    return {
        confirmationStatus: 'confirmed',
        confirmations: 7n,
        err: null,
        slot: 1234n,
        ...overrides,
    };
}

const dispatch = vi.fn<Dispatch<TransactionStatus>>();

beforeEach(() => {
    vi.resetAllMocks();
});

describe('fetchTransactionStatus', () => {
    it('should convert kit bigints to numbers and not fetch the block time', async () => {
        getSignatureStatuses.mockResolvedValue({ value: [status()] });

        await fetchTransactionStatus(dispatch, DEFAULT_SIGNATURE, Cluster.Mainnet, MOCK_URL);

        expect(getRpc).toHaveBeenCalledWith(MOCK_URL);
        expect(getSignatureStatuses).toHaveBeenCalledTimes(1);
        expect(getSignatureStatuses).toHaveBeenCalledWith([DEFAULT_SIGNATURE], { searchTransactionHistory: true });
        expect(lastDispatch(dispatch).data?.info).not.toHaveProperty('timestamp');
        expect(lastDispatch(dispatch)).toMatchObject({
            data: {
                info: {
                    confirmationStatus: 'confirmed',
                    confirmations: 7,
                    result: { err: null },
                    slot: 1234,
                },
                signature: DEFAULT_SIGNATURE,
            },
            status: FetchStatus.Fetched,
        });
    });

    it('should fetch the status of a v2 transaction ID by its index key', async () => {
        getSignatureStatuses.mockResolvedValue({ value: [status()] });

        await fetchTransactionStatus(dispatch, V2_TRANSACTION_ID, Cluster.Mainnet, MOCK_URL);

        expect(getSignatureStatuses).toHaveBeenCalledWith([V2_INDEX_KEY], { searchTransactionHistory: true });
        expect(lastDispatch(dispatch).status).toBe(FetchStatus.Fetched);
    });

    it('should report max confirmations for a rooted signature', async () => {
        getSignatureStatuses.mockResolvedValue({
            value: [status({ confirmationStatus: 'finalized', confirmations: null })],
        });

        await fetchTransactionStatus(dispatch, DEFAULT_SIGNATURE, Cluster.Mainnet, MOCK_URL);

        expect(lastDispatch(dispatch).data?.info?.confirmations).toBe('max');
    });

    it('should drop a null confirmationStatus rather than leaking it downstream', async () => {
        getSignatureStatuses.mockResolvedValue({ value: [status({ confirmationStatus: null })] });

        await fetchTransactionStatus(dispatch, DEFAULT_SIGNATURE, Cluster.Mainnet, MOCK_URL);

        const info = lastDispatch(dispatch).data?.info;
        expect(info?.confirmationStatus).toBeUndefined();
        expect(info && 'confirmationStatus' in info).toBe(true);
    });

    it('should treat a null status entry as a fetched-but-missing signature', async () => {
        getSignatureStatuses.mockResolvedValue({ value: [null] });

        await fetchTransactionStatus(dispatch, DEFAULT_SIGNATURE, Cluster.Mainnet, MOCK_URL);

        expect(lastDispatch(dispatch)).toMatchObject({
            data: { info: null, signature: DEFAULT_SIGNATURE },
            status: FetchStatus.Fetched,
        });
    });

    it('should strip bigints out of the transaction error', async () => {
        getSignatureStatuses.mockResolvedValue({
            value: [status({ err: { InstructionError: [2n, { Custom: 6001n }] } })],
        });

        await fetchTransactionStatus(dispatch, DEFAULT_SIGNATURE, Cluster.Mainnet, MOCK_URL);

        const err = lastDispatch(dispatch).data?.info?.result.err;
        expect(err).toStrictEqual({ InstructionError: [2, { Custom: 6001 }] });
        expect(() => JSON.stringify(err)).not.toThrow();
    });

    it('should dispatch FetchFailed when the response carries the wrong number of statuses', async () => {
        getSignatureStatuses.mockResolvedValue({ value: [] });

        await fetchTransactionStatus(dispatch, DEFAULT_SIGNATURE, Cluster.Mainnet, MOCK_URL);

        expect(lastDispatch(dispatch)).toMatchObject({ data: undefined, status: FetchStatus.FetchFailed });
    });

    it('should dispatch FetchFailed when the status request throws', async () => {
        getSignatureStatuses.mockRejectedValue(new Error('rpc boom'));

        await fetchTransactionStatus(dispatch, DEFAULT_SIGNATURE, Cluster.Mainnet, MOCK_URL);

        expect(lastDispatch(dispatch)).toMatchObject({ data: undefined, status: FetchStatus.FetchFailed });
    });
});
