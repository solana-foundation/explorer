import { address } from '@solana/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { stubFetch } from '@/app/__tests__/rpc-fetch';
import { addBreadcrumb } from '@/app/shared/lib/sentry';

import { getRpc } from '../get-rpc';

// The shared setup mocks `createSolanaRpc`; these tests need the answers that kit really reads.
vi.unmock('@solana/kit');

const OWNER = address('11111111111111111111111111111111');
const PROGRAM = { programId: address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') };
const URL = 'https://api.testnet.solana.com';
const AGAVE = '4.5.2';
const CLOUDBREAK = '4.5.0+cloudbreak0.3.0';
const METHOD_NOT_FOUND = { error: { code: -32601, message: 'Method not found' } };

describe('apiVersion breadcrumbs', () => {
    const { respondWith } = stubFetch();

    beforeEach(() => {
        vi.mocked(addBreadcrumb).mockClear();
    });

    it('should name the version, the provider, and the endpoint', async () => {
        respondWith(200, answer(versioned(AGAVE, 5)));

        await getRpc({ provider: 'adapting', url: URL }).getBalance(OWNER).send();

        expect(addBreadcrumb).toHaveBeenCalledWith({
            category: 'rpc',
            data: { apiVersion: AGAVE, endpoint: 'api.testnet.solana.com', provider: 'adapting' },
            level: 'info',
            message: 'getBalance',
        });
    });

    it('should keep the version of every call when one URL answers with different software', async () => {
        const rpc = getRpc(URL);
        respondWith(200, answer(versioned(AGAVE, 5)));
        await rpc.getBalance(OWNER).send();
        respondWith(200, answer(versioned(CLOUDBREAK, 5)));
        await rpc.getBalance(OWNER).send();
        respondWith(200, answer(versioned(CLOUDBREAK, [])));
        await rpc.getTokenAccountsByOwner(OWNER, PROGRAM, { encoding: 'jsonParsed' }).send();

        expect(breadcrumbs()).toEqual([
            ['getBalance', AGAVE, 'info'],
            ['getBalance', CLOUDBREAK, 'info'],
            ['getTokenAccountsByOwner', CLOUDBREAK, 'info'],
        ]);
    });

    it.each([
        { body: answer(METHOD_NOT_FOUND), name: 'an RPC error', status: 200 },
        { body: {}, name: 'an HTTP error', status: 503 },
    ])('should mark the call that failed with $name', async ({ body, status }) => {
        respondWith(status, body);

        await expect(getRpc(URL).getBalance(OWNER).send()).rejects.toThrow();

        expect(breadcrumbs()).toEqual([['getBalance', 'not provided', 'error']]);
    });

    it('should show every request that a rule sends', async () => {
        respondWith(200, answer(METHOD_NOT_FOUND));
        respondWith(200, answer({ result: { token_accounts: [] } }));
        respondWith(200, answer(versioned(AGAVE, [])));

        await getRpc({ provider: 'adapting', url: URL })
            .getTokenAccountsByOwner(OWNER, PROGRAM, { encoding: 'jsonParsed' })
            .send();

        expect(breadcrumbs()).toEqual([
            ['getTokenAccountsByOwner', 'not provided', 'error'],
            ['getTokenAccounts', 'not provided', 'info'],
            ['getMultipleAccounts', AGAVE, 'info'],
        ]);
    });

    it.each(['https://notsolana.com/secret-key', 'https://solana.com.example.com'])(
        'should keep the host of %s out',
        async url => {
            respondWith(200, answer(versioned(AGAVE, 5)));

            await getRpc(url).getBalance(OWNER).send();

            expect(vi.mocked(addBreadcrumb).mock.calls[0]?.[0].data).toEqual({
                apiVersion: AGAVE,
                endpoint: 'other',
                provider: 'default',
            });
        },
    );
});

function breadcrumbs() {
    return vi
        .mocked(addBreadcrumb)
        .mock.calls.map(([{ data, level, message }]) => [message, data?.['apiVersion'], level]);
}

function versioned(apiVersion: string, value: unknown) {
    return { result: { context: { apiVersion, slot: 1 }, value } };
}

function answer(body: Record<string, unknown>) {
    return { id: '1', jsonrpc: '2.0', ...body };
}
