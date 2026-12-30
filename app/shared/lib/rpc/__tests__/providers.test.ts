import { address } from '@solana/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAbortableRpc, getRpc } from '../get-rpc';

// The shared setup mocks `createSolanaRpc`; these tests need the request that is really sent.
vi.unmock('@solana/kit');

const OWNER = address('11111111111111111111111111111111');
const PROGRAM = { programId: address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') };
const URL = 'https://devnet.rpc.address';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
    fetchMock.mockImplementation(async () =>
        Response.json({ id: '1', jsonrpc: '2.0', result: { context: { slot: 1 }, value: [] } }),
    );
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
});

function sentRequest() {
    return JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
}

describe('getRpc — what each provider sends', () => {
    it.each([
        { asked: 'processed', provider: 'adapting', sent: { commitment: 'confirmed' } },
        // kit leaves out `finalized`, which is the default of the RPC.
        { asked: 'finalized', provider: 'adapting', sent: {} },
        { asked: 'processed', provider: 'default', sent: { commitment: 'processed' } },
    ] as const)('should send $sent when $provider is asked for $asked token accounts', async row => {
        const response = await getRpc({ provider: row.provider, url: URL })
            .getTokenAccountsByOwner(OWNER, PROGRAM, { commitment: row.asked, encoding: 'jsonParsed' })
            .send();

        const { method, params } = sentRequest();
        expect(method).toBe('getTokenAccountsByOwner');
        expect(params).toEqual([OWNER, PROGRAM, { ...row.sent, encoding: 'jsonParsed' }]);
        expect(fetchMock.mock.calls[0]?.[0]).toBe(URL);
        expect(response.value).toEqual([]);
    });

    it('should leave a method without an override untouched', async () => {
        await getRpc({ provider: 'adapting', url: URL })
            .getAccountInfo(OWNER, { commitment: 'processed', encoding: 'base64' })
            .send();

        expect(sentRequest().params).toEqual([OWNER, { commitment: 'processed', encoding: 'base64' }]);
    });
});

describe('createAbortableRpc — what it sends', () => {
    it('should send the request unchanged and cancel it when the signal fires', async () => {
        const deadline = new AbortController();
        fetchMock.mockImplementation(() => new Promise(() => {}));

        const pending = createAbortableRpc(URL, deadline.signal)
            .getTokenAccountsByOwner(OWNER, PROGRAM, { commitment: 'processed', encoding: 'jsonParsed' })
            .send();
        const rejection = expect(pending).rejects.toHaveProperty('name', 'AbortError');
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        deadline.abort();
        await rejection;

        expect(sentRequest().params).toEqual([OWNER, PROGRAM, { commitment: 'processed', encoding: 'jsonParsed' }]);
        await vi.waitFor(() => expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true));
    });
});
