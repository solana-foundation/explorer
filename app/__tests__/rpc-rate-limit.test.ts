import { gen } from '@__fixtures__/gen';
import { fetchBlock } from '@entities/block-data';
import { resolveDomain } from '@entities/domain/server';
import { isStakeAccount } from '@entities/stake-rewards/server';
import { fetchRawTransaction } from '@entities/transaction-data';
import { createAbortableRpc, getRpc } from '@shared/lib/rpc';
import { address, isSolanaError, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR } from '@solana/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchGenesisHash } from '@/app/entities/cluster/api/fetch-genesis-hash';
import { resolveProgramIdlsClient } from '@/app/entities/idl/api/load-resolve-program-idls';
import { getSignatureStatus } from '@/app/entities/transaction-data/api/find-transaction-cluster';
import { fetchSecurityTxtClient } from '@/app/features/security-txt/api/load-fetch-security-txt';
import { Cluster } from '@/app/utils/cluster';

import { stubFetch } from './rpc-fetch';

// The shared setup mocks the kit factories; these tests need the failure that kit really throws.
vi.unmock('@solana/kit');

const URL = 'https://custom.rpc.address';
const ADDRESS = address(gen.address(1));
const SIGNATURE = gen.signature(1);

const { fetchMock } = stubFetch();

beforeEach(() => {
    fetchMock.mockImplementation(async () => new Response('{}', { status: 429 }));
});

afterEach(() => vi.clearAllMocks());

describe('a rate limit from an RPC endpoint', () => {
    // Two requests where a library reads two accounts for one answer.
    it.each([
        ['getRpc', 1, () => getRpc(URL).getSlot().send()],
        ['createAbortableRpc', 1, () => createAbortableRpc(URL, new AbortController().signal).getSlot().send()],
        ['fetchBlock', 1, () => fetchBlock(URL, 1)],
        ['fetchGenesisHash', 1, () => fetchGenesisHash(URL)],
        ['fetchRawTransaction', 1, () => fetchRawTransaction(URL, SIGNATURE)],
        ['getSignatureStatus', 1, () => rethrow(getSignatureStatus(Cluster.Devnet, SIGNATURE))],
        ['isStakeAccount', 1, () => isStakeAccount({ address: ADDRESS, rpcUrl: URL })],
        ['resolveDomain', 1, () => resolveDomain('toly.sns')],
        ['resolveProgramIdlsClient', 2, () => resolveProgramIdlsClient({ programId: ADDRESS, url: URL })],
        ['fetchSecurityTxtClient', 2, () => fetchSecurityTxtClient({ programId: ADDRESS, url: URL })],
    ])('should reach the caller of %s without a retry', async (_name, requests, call) => {
        const error = await call().catch((cause: unknown) => cause);

        expect(rateLimitStatus(error)).toBe(429);
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(requests));
    });

    it('should not be remembered by the shared client', async () => {
        await expect(getRpc(URL).getSlot().send()).rejects.toThrow();
        fetchMock.mockResolvedValueOnce(Response.json({ id: 1, jsonrpc: '2.0', result: 7 }));

        await expect(getRpc(URL).getSlot().send()).resolves.toBe(7n);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });
});

async function rethrow(pending: ReturnType<typeof getSignatureStatus>) {
    const [error] = await pending;
    if (error) throw error;
}

function rateLimitStatus(error: unknown): number | undefined {
    return isSolanaError(error, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR) ? error.context.statusCode : undefined;
}
