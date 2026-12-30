import { address } from '@solana/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getRpc } from '../get-rpc';
import type { RpcProviderName } from '../providers';

// The shared setup mocks `createSolanaRpc`; these tests need the requests that are really sent.
vi.unmock('@solana/kit');

const OWNER = address('11111111111111111111111111111111');
const TOKEN = address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const TOKEN_2022 = address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
const URL = 'https://mainnet.rpc.address';

type Reply = { body?: Record<string, unknown>; status?: number };
const NOT_FOUND: Reply = { body: { error: { code: -32601, message: 'Method not found' } } };

const replies = new Map<string, (params: unknown) => Reply>();
const sent: { method: string; params: unknown }[] = [];

beforeEach(() => {
    sent.length = 0;
    replies.clear();
    replies.set('getTokenAccountsByOwner', () => NOT_FOUND);
    replies.set('getTokenAccounts', () => listed(['a']));
    replies.set('getMultipleAccounts', params => {
        const [addresses] = params as [string[]];
        return { body: { result: { context: { slot: 7 }, value: addresses.map(() => account(TOKEN)) } } };
    });
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
        const { method, params } = JSON.parse(String(init.body));
        sent.push({ method, params });
        const { body, status = 200 } = replies.get(method)?.(params) ?? NOT_FOUND;
        return Response.json({ id: '1', jsonrpc: '2.0', ...body }, { status });
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

function account(owner: string) {
    return { data: ['', 'base64'], executable: false, lamports: 1, owner, rentEpoch: 0, space: 0 };
}

function listed(addresses: string[]): Reply {
    return { body: { result: { token_accounts: addresses.map(item => ({ address: item })) } } };
}

function fetchTokens(provider: RpcProviderName = 'adapting') {
    return getRpc({ provider, url: URL })
        .getTokenAccountsByOwner(OWNER, { programId: TOKEN }, { commitment: 'confirmed', encoding: 'base64' })
        .send();
}

const methods = () => sent.map(({ method }) => method);

describe('getTokenAccountsByOwner — with the token index as the second source', () => {
    it.each([
        { name: 'the method is not found', reply: NOT_FOUND },
        { name: 'the program is not indexed', reply: { body: { error: { code: -32010, message: 'excluded' } } } },
        { name: 'the endpoint answers 429', reply: { body: {}, status: 429 } },
    ])('should read the index when $name', async ({ reply }) => {
        replies.set('getTokenAccountsByOwner', () => reply);

        const { context, value } = await fetchTokens();

        expect(context.slot).toBe(7n);
        expect(value).toEqual([
            { account: { ...account(TOKEN), lamports: 1n, rentEpoch: 0n, space: 0n }, pubkey: 'a' },
        ]);
        expect(sent.slice(1)).toEqual([
            {
                method: 'getTokenAccounts',
                params: { limit: 1000, options: { showZeroBalance: true }, ownerAddress: OWNER },
            },
            { method: 'getMultipleAccounts', params: [['a'], { commitment: 'confirmed', encoding: 'base64' }] },
        ]);
    });

    it('should not read the index when the endpoint serves the method', async () => {
        replies.set('getTokenAccountsByOwner', () => ({ body: { result: { context: { slot: 1 }, value: [] } } }));

        expect((await fetchTokens()).context.slot).toBe(1n);
        expect(methods()).toEqual(['getTokenAccountsByOwner']);
    });

    it('should not read the index for another error', async () => {
        replies.set('getTokenAccountsByOwner', () => ({ body: { error: { code: -32602, message: 'Invalid' } } }));

        await expect(fetchTokens()).rejects.toThrow('Invalid');
        expect(methods()).toEqual(['getTokenAccountsByOwner']);
    });

    it('should not read the index for an HTTP error that is not a rate limit', async () => {
        replies.set('getTokenAccountsByOwner', () => ({ body: {}, status: 500 }));

        await expect(fetchTokens()).rejects.toMatchObject({ context: { statusCode: 500 } });
        expect(methods()).toEqual(['getTokenAccountsByOwner']);
    });

    it('should throw the rate limit when the endpoint has no index', async () => {
        replies.set('getTokenAccountsByOwner', () => ({ body: {}, status: 429 }));
        replies.set('getTokenAccounts', () => NOT_FOUND);

        await expect(fetchTokens()).rejects.toMatchObject({ context: { statusCode: 429 } });
        expect(methods()).toContain('getTokenAccounts');
    });

    it('should not read the index with the default provider', async () => {
        await expect(fetchTokens('default')).rejects.toThrow();
        expect(methods()).toEqual(['getTokenAccountsByOwner']);
    });

    it('should leave out closed accounts and accounts of the other token program', async () => {
        replies.set('getTokenAccounts', () => listed(['closed', 'other', 'kept']));
        replies.set('getMultipleAccounts', () => ({
            body: { result: { context: { slot: 7 }, value: [null, account(TOKEN_2022), account(TOKEN)] } },
        }));

        expect((await fetchTokens()).value.map(({ pubkey }) => pubkey)).toEqual(['kept']);
    });

    it('should keep the order of the accounts across calls', async () => {
        const addresses = Array.from({ length: 101 }, (_, index) => `account-${index}`);
        replies.set('getTokenAccounts', () => listed(addresses));

        expect((await fetchTokens()).value.map(({ pubkey }) => pubkey)).toEqual(addresses);
        expect(methods().filter(method => method === 'getMultipleAccounts')).toHaveLength(2);
    });

    it('should return an empty list for a wallet without token accounts', async () => {
        replies.set('getTokenAccounts', () => listed([]));

        expect(await fetchTokens()).toEqual({ context: { slot: 7n }, value: [] });
    });

    it.each([
        { method: 'getTokenAccounts', name: 'the endpoint has no index', reply: NOT_FOUND },
        {
            method: 'getTokenAccounts',
            name: 'the index has more accounts than one page',
            reply: listed(Array.from({ length: 1000 }, (_, index) => `account-${index}`)),
        },
        { method: 'getMultipleAccounts', name: 'the accounts cannot be read', reply: { body: {}, status: 500 } },
    ])('should throw the original error when $name', async ({ method, reply }) => {
        replies.set(method, () => reply);

        await expect(fetchTokens()).rejects.toMatchObject({ context: { __code: -32601 } });
        expect(methods()).toContain(method);
    });
});
