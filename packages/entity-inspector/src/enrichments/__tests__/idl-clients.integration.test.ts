import { Compression, DataSource, Encoding, Format, getMetadataEncoder } from '@solana-program/program-metadata';
import { address } from '@solana/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { gen } from '../../__tests__/gen.js';
import { createIdlClientResolver } from '../idl-clients.js';

const RPC_ENDPOINTS = {
    devnet: 'https://devnet.rpc.address',
    'mainnet-beta': 'https://mainnet-beta.rpc.address',
    testnet: 'https://testnet.rpc.address',
};
const PROGRAM = address('GsbwXfJraMomNxBcpR3DBr9yoWR2PmN93PEaYJz7MSTN');

describe('createIdlClientResolver — real IDL resolution over a stubbed RPC transport', () => {
    beforeEach(() => {
        const account = {
            data: [Buffer.from(urlHostedIdlAccount()).toString('base64'), 'base64'],
            executable: false,
            lamports: 1,
            owner: gen.systemProgram,
            rentEpoch: 0,
            space: 0,
        };
        vi.stubGlobal('fetch', async () =>
            Response.json({ id: '0', jsonrpc: '2.0', result: { context: { slot: 0 }, value: account } }),
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('should not report an IDL hosted at a URL as a failure that a later fetch can fix', async () => {
        const logger = { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() };
        const onUnavailable = vi.fn();

        await expect(
            createIdlClientResolver(RPC_ENDPOINTS, logger, onUnavailable)(PROGRAM, 'mainnet-beta'),
        ).resolves.toBeNull();

        expect(logger.warn).toHaveBeenCalledWith('[entity-inspector] idl client resolution failed', expect.anything());
        expect(onUnavailable).not.toHaveBeenCalled();
    });
});

function urlHostedIdlAccount(): Uint8Array {
    const data = new TextEncoder().encode('https://idl.invalid/x');
    return Uint8Array.from(
        getMetadataEncoder().encode({
            authority: null,
            canonical: true,
            compression: Compression.None,
            data,
            dataLength: data.length,
            dataSource: DataSource.Url,
            encoding: Encoding.Utf8,
            format: Format.Json,
            mutable: true,
            program: PROGRAM,
            seed: 'idl',
        }),
    );
}
