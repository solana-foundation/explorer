import { Compression, DataSource, Encoding, Format, getMetadataEncoder } from '@solana-program/program-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { gen } from '../../__tests__/gen.js';
import { createIdlClientResolver } from '../idl-clients.js';

const RPC_ENDPOINTS = {
    devnet: 'https://devnet.rpc.address',
    'mainnet-beta': 'https://mainnet-beta.rpc.address',
    testnet: 'https://testnet.rpc.address',
};
const PROGRAM = gen.address(1);

describe('createIdlClientResolver — real IDL resolution over a stubbed RPC transport', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it.each([
        ['no failure for an IDL hosted at a URL', () => respondWith(DataSource.Url, Compression.None), []],
        [
            'an unreadable IDL for corrupt PMP bytes',
            () => respondWith(DataSource.Direct, Compression.Zlib),
            [['unreadable']],
        ],
        [
            'an unavailable IDL for a dropped connection',
            () => vi.stubGlobal('fetch', () => Promise.reject(new TypeError('fetch failed'))),
            [['unavailable']],
        ],
    ])('should report %s', async (_case, arrange, failures) => {
        arrange();
        const logger = { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() };
        const onFailure = vi.fn();

        await expect(
            createIdlClientResolver(RPC_ENDPOINTS, logger, onFailure)(PROGRAM, 'mainnet-beta'),
        ).resolves.toBeNull();

        expect(logger.warn).toHaveBeenCalledWith('[entity-inspector] idl client resolution failed', expect.anything());
        expect(onFailure.mock.calls).toEqual(failures);
    });
});

function respondWith(dataSource: DataSource, compression: Compression): void {
    const account = {
        data: [Buffer.from(metadataAccount(dataSource, compression)).toString('base64'), 'base64'],
        executable: false,
        lamports: 1,
        owner: gen.systemProgram,
        rentEpoch: 0,
        space: 0,
    };
    vi.stubGlobal('fetch', async () =>
        Response.json({ id: '0', jsonrpc: '2.0', result: { context: { slot: 0 }, value: account } }),
    );
}

function metadataAccount(dataSource: DataSource, compression: Compression): Uint8Array {
    const data = new TextEncoder().encode('https://idl.invalid/x');
    return Uint8Array.from(
        getMetadataEncoder().encode({
            authority: null,
            canonical: true,
            compression,
            data,
            dataLength: data.length,
            dataSource,
            encoding: Encoding.Utf8,
            format: Format.Json,
            mutable: true,
            program: PROGRAM,
            seed: 'idl',
        }),
    );
}
