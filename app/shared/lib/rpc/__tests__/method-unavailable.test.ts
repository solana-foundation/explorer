import { isSolanaError } from '@solana/kit';
import { describe, expect, it, vi } from 'vitest';

import { stubFetch } from '@/app/__tests__/rpc-fetch';

import { getRpc, type SolanaRpc } from '../get-rpc';
import { orUnavailable, RpcMethodUnavailableError } from '../method-unavailable';
import type { RpcProviderName } from '../providers';

// The shared setup mocks `createSolanaRpc`; these tests need the failures that kit really throws.
vi.unmock('@solana/kit');

const METHOD_NOT_FOUND = { code: -32601, message: 'Method not found' };

const OPTIONAL_METHODS = [
    { method: 'getSupply', request: (rpc: SolanaRpc) => rpc.getSupply().send() },
    { method: 'getVoteAccounts', request: (rpc: SolanaRpc) => rpc.getVoteAccounts().send() },
];

describe('optional RPC methods', () => {
    const { fetchMock, respondWith } = stubFetch();

    function rpcFor(provider: RpcProviderName) {
        return getRpc({ provider, url: 'https://devnet.rpc.address' });
    }

    it.each(OPTIONAL_METHODS)('should say that $method is unavailable', async ({ method, request }) => {
        respondWith(200, answer({ error: METHOD_NOT_FOUND }));

        const error = await request(rpcFor('adapting')).catch(caught => caught);

        expect(error).toBeInstanceOf(RpcMethodUnavailableError);
        expect(error.message).toContain(method);
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('should not say that a method outside the list is unavailable', async () => {
        respondWith(200, answer({ error: METHOD_NOT_FOUND }));

        await expect(rpcFor('adapting').getEpochInfo().send()).rejects.toMatchObject({
            context: { __code: -32601 },
        });
    });

    it('should pass on the original failure with the default provider', async () => {
        respondWith(200, answer({ error: METHOD_NOT_FOUND }));

        await expect(rpcFor('default').getSupply().send()).rejects.toMatchObject({ context: { __code: -32601 } });
    });

    it.each([
        { body: answer({ error: { code: -32005, message: 'Node is unhealthy' } }), name: 'an RPC error', status: 200 },
        { body: {}, name: 'an HTTP error', status: 503 },
    ])('should pass on the original failure for $name', async ({ body, status }) => {
        respondWith(status, body);

        const error = await rpcFor('adapting')
            .getSupply()
            .send()
            .catch(caught => caught);

        expect(isSolanaError(error)).toBe(true);
    });

    it('should return the answer when the endpoint serves the method', async () => {
        respondWith(200, answer({ result: { current: [{ activatedStake: 5 }], delinquent: [] } }));

        expect(await rpcFor('adapting').getVoteAccounts().send()).toEqual({
            current: [{ activatedStake: 5n }],
            delinquent: [],
        });
    });
});

describe('orUnavailable', () => {
    it('should turn an unavailable method into a value', async () => {
        const answer = Promise.reject(new RpcMethodUnavailableError('getSupply'));

        expect(await orUnavailable(answer)).toEqual({ kind: 'unavailable' });
    });

    it('should reject with every other failure', async () => {
        const failure = new Error('rpc down');

        await expect(orUnavailable(Promise.reject(failure))).rejects.toBe(failure);
    });
});

function answer(body: Record<string, unknown>) {
    return { id: '1', jsonrpc: '2.0', ...body };
}
