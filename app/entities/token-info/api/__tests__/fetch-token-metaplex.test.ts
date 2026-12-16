import {
    getMetadataAddress,
    getMetadataCodec,
    Key,
    type Metadata,
    TokenStandard,
} from '@explorer/decoder-mpl-token-metadata';
import { type Address, address, none, some } from '@solana/kit';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { gen } from '@/app/__fixtures__/gen';
import { httpError } from '@/app/__tests__/rpc-errors';
import { MAX_SIZE, statusError } from '@/app/api/metadata/proxy';
import { rpcAccount } from '@/app/entities/nft/__fixtures__/account-rpc';
import { makeMetadata } from '@/app/entities/nft/__fixtures__/make-nft-data';
import { Logger } from '@/app/shared/lib/logger';
import { err, ok } from '@/app/shared/lib/result';

const MINT_A = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const MINT_B = 'So11111111111111111111111111111111111111112';
const METADATA_A = '5x38Kp4hvdomTCnCrAny4UtMUt5rQBdB6px2K1Ui45Wq';
const METADATA_B = '6dM4TqWyWJsbx7obrdLcviBkTafD5E8av61zfU6jq57X';
const RPC = 'https://rpc.example.com';
// A well-known valid CIDv0, as in app/features/metadata/__tests__/utils.test.ts.
const VALID_CID = 'QmWATWQ7fVPP2EFGu71UkfnqhYXDYH566qy47CnJDgvs8u';

const mocks = vi.hoisted(() => ({
    fetchResource: vi.fn(),
    getMultipleAccounts: vi.fn(),
    readMetadata: vi.fn(),
}));

vi.mock('@entities/cluster/@x/token-info', () => ({
    getRpc: vi.fn(() => ({
        getMultipleAccounts: (addresses: Address[], config: { encoding: string }) => ({
            send: () =>
                config.encoding === 'base64'
                    ? metadataAccounts(addresses)
                    : mocks.getMultipleAccounts(addresses, config),
        }),
    })),
}));
// The off-chain JSON is read through the metadata proxy's hardened fetcher, in process.
vi.mock('@/app/api/metadata/proxy/feature', async () => {
    const actual = await vi.importActual<typeof import('@/app/api/metadata/proxy/feature')>(
        '@/app/api/metadata/proxy/feature',
    );
    return { ...actual, fetchResource: mocks.fetchResource };
});

function metadata(mint: string, overrides: Partial<Metadata> = {}): Metadata {
    return makeMetadata({
        mint: address(mint),
        name: 'USD Coin',
        symbol: 'USDC',
        tokenStandard: some(TokenStandard.Fungible),
        ...overrides,
    });
}

type RawMetadataAccount = { mint: string; bytes: Uint8Array };

async function metadataAccounts(addresses: Address[]) {
    const accounts: (Metadata | RawMetadataAccount)[] = await mocks.readMetadata(addresses);
    const byAddress = new Map(
        await Promise.all(
            accounts.map(async account => {
                const bytes = 'bytes' in account ? account.bytes : Uint8Array.from(getMetadataCodec().encode(account));
                return [await getMetadataAddress(address(account.mint)), bytes] as const;
            }),
        ),
    );
    return { value: addresses.map(pda => rpcAccount(byAddress.get(pda))) };
}

function parsedMint(decimals: number) {
    return { data: { parsed: { info: { decimals } } } };
}

/** Shape `fetchResource` resolves to for a JSON body. */
function jsonResource(data: unknown) {
    return resource(data, 'application/json');
}

function resource(data: unknown, contentType: string) {
    return ok({ byteLength: 0, data, headers: new Headers({ 'content-type': contentType }), host: 'example.com' });
}

async function importSubject() {
    return await import('../fetch-token-metaplex');
}

describe('getTokenInfosFromMetaplex', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.readMetadata.mockResolvedValue([]);
        mocks.getMultipleAccounts.mockResolvedValue({ value: [] });
        mocks.fetchResource.mockResolvedValue(jsonResource({}));
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.useRealTimers();
    });

    it('should not touch the network without addresses', async () => {
        const { getTokenInfosFromMetaplex } = await importSubject();
        await expect(getTokenInfosFromMetaplex([], RPC)).resolves.toEqual([]);
        expect(mocks.readMetadata).not.toHaveBeenCalled();
    });

    it('should return nothing when no RPC endpoint is configured', async () => {
        const { getTokenInfosFromMetaplex } = await importSubject();
        await expect(getTokenInfosFromMetaplex([MINT_A], '')).resolves.toEqual([]);
        expect(mocks.readMetadata).not.toHaveBeenCalled();
    });

    it('should look up one metadata PDA per requested mint', async () => {
        const { getTokenInfosFromMetaplex } = await importSubject();
        await getTokenInfosFromMetaplex([MINT_A, MINT_B], RPC);

        expect(mocks.readMetadata).toHaveBeenCalledWith([METADATA_A, METADATA_B]);
    });

    it('should not read the metadata of a redacted mint', async () => {
        vi.stubEnv('NEXT_PUBLIC_BAD_TOKENS', MINT_A);

        const { getTokenInfosFromMetaplex } = await importSubject();
        await getTokenInfosFromMetaplex([MINT_A, MINT_B], RPC);

        expect(mocks.readMetadata).toHaveBeenCalledWith([METADATA_B]);
    });

    it('should batch the metadata lookup so it stays under the getMultipleAccounts key limit', async () => {
        const addresses = Array.from({ length: 230 }, (_, i) => gen.address(i));

        const { getTokenInfosFromMetaplex } = await importSubject();
        await getTokenInfosFromMetaplex(addresses, RPC);

        expect(mocks.readMetadata).toHaveBeenCalledTimes(3);
        const batchSizes = mocks.readMetadata.mock.calls.map(([pdas]) => pdas.length);
        expect(batchSizes).toEqual([100, 100, 30]);
    });

    it.each([
        ['the RPC call fails', () => Promise.reject(new Error('rpc exploded'))],
        [
            'an account does not decode',
            () => Promise.resolve([{ bytes: Uint8Array.of(Key.MetadataV1), mint: gen.address(0) }]),
        ],
    ])('should keep the mints a surviving batch resolved when %s in another batch', async (_, readFirstBatch) => {
        const onError = vi.fn();
        const addresses = [...Array.from({ length: 149 }, (_, i) => gen.address(i)), MINT_B];
        mocks.readMetadata.mockImplementationOnce(readFirstBatch).mockResolvedValueOnce([metadata(MINT_B)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(9)] });

        const { getTokenInfosFromMetaplex } = await importSubject();
        const result = await getTokenInfosFromMetaplex(addresses, RPC, { onError });

        expect(result.map(t => t.address)).toEqual([MINT_B]);
        expect(onError).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should read a batch again when the RPC rate limits the first read', async () => {
        vi.useFakeTimers().setTimerTickMode('nextTimerAsync');
        const onError = vi.fn();
        mocks.readMetadata.mockResolvedValue([metadata(MINT_A)]).mockRejectedValueOnce(httpError(429));

        const { getTokenInfosFromMetaplex } = await importSubject();
        const result = await getTokenInfosFromMetaplex([MINT_A], RPC, { onError });

        expect(result.map(t => t.address)).toEqual([MINT_A]);
        expect(onError).not.toHaveBeenCalled();
    });

    it('should map on-chain metadata into unverified token info', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });
        mocks.fetchResource.mockResolvedValueOnce(jsonResource({ image: 'https://example.com/logo.png' }));

        const { getTokenInfosFromMetaplex } = await importSubject();

        await expect(getTokenInfosFromMetaplex([MINT_A], RPC)).resolves.toEqual([
            {
                address: MINT_A,
                decimals: 6,
                logoURI: 'https://example.com/logo.png',
                name: 'USD Coin',
                symbol: 'USDC',
                verified: false,
            },
        ]);
        expect(Logger.info).toHaveBeenCalledWith('[api:metadata-proxy] Resource fetched', {
            byteLength: 0,
            contentType: 'application/json',
            host: 'example.com',
            maxSize: MAX_SIZE,
        });
    });

    it('should keep only mints whose token standard is Fungible', async () => {
        mocks.readMetadata.mockResolvedValueOnce([
            metadata(MINT_A),
            metadata(MINT_B, { tokenStandard: some(TokenStandard.NonFungible) }),
        ]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });

        const { getTokenInfosFromMetaplex } = await importSubject();
        const result = await getTokenInfosFromMetaplex([MINT_A, MINT_B], RPC);

        expect(result.map(t => t.address)).toEqual([MINT_A]);
    });

    it('should drop mints that declare no token standard', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A, { tokenStandard: none() })]);

        const { getTokenInfosFromMetaplex } = await importSubject();

        await expect(getTokenInfosFromMetaplex([MINT_A], RPC)).resolves.toEqual([]);
        // Nothing survived the filter, so the mint accounts are never read.
        expect(mocks.getMultipleAccounts).not.toHaveBeenCalled();
    });

    it('should read decimals from the mint account, including zero', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(0)] });

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC);

        expect(result?.decimals).toBe(0);
    });

    it('should fall back to 6 decimals when the mint account is missing', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [null] });

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC);

        expect(result?.decimals).toBe(6);
    });

    it('should report no logo when the off-chain JSON has no image', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });
        mocks.fetchResource.mockResolvedValueOnce(jsonResource({}));

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC);
        assert.isDefined(result);

        expect(result.logoURI).toBeUndefined();
    });

    // Regression guard: this must never build a URL from the incoming request's host, and must
    // never fetch the mint's URI outside the proxy's hardened fetcher.
    it('should read the off-chain JSON through the proxy fetcher, bounded by the timeout', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });

        const { getTokenInfosFromMetaplex, METAPLEX_TIMEOUT_MS } = await importSubject();
        await getTokenInfosFromMetaplex([MINT_A], RPC);

        expect(mocks.fetchResource).toHaveBeenCalledWith(
            'https://example.com/metadata.json',
            expect.objectContaining({ timeout: METAPLEX_TIMEOUT_MS }),
        );
    });

    it('should keep the off-chain reads within the concurrency limit', async () => {
        const addresses = Array.from({ length: 20 }, (_, i) => gen.address(i));
        mocks.readMetadata.mockResolvedValueOnce(addresses.map(address => metadata(address)));
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: addresses.map(() => parsedMint(6)) });

        let inFlight = 0;
        let peak = 0;
        mocks.fetchResource.mockImplementation(async () => {
            inFlight++;
            peak = Math.max(peak, inFlight);
            await new Promise(resolve => setTimeout(resolve, 0));
            inFlight--;
            return jsonResource({});
        });

        const { getTokenInfosFromMetaplex, LOGO_CONCURRENCY } = await importSubject();
        await getTokenInfosFromMetaplex(addresses, RPC);

        expect(mocks.fetchResource).toHaveBeenCalledTimes(addresses.length);
        expect(peak).toBeGreaterThan(1);
        expect(peak).toBeLessThanOrEqual(LOGO_CONCURRENCY);
    });

    it('should keep every logo with its own mint when the reads settle out of order', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A), metadata(MINT_B)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6), parsedMint(6)] });
        mocks.fetchResource
            .mockImplementationOnce(
                () => new Promise(resolve => setTimeout(() => resolve(jsonResource({ image: 'logo-a' })), 10)),
            )
            .mockResolvedValueOnce(jsonResource({ image: 'logo-b' }));

        const { getTokenInfosFromMetaplex } = await importSubject();
        const result = await getTokenInfosFromMetaplex([MINT_A, MINT_B], RPC);

        expect(result.map(t => [t.address, t.logoURI])).toEqual([
            [MINT_A, 'logo-a'],
            [MINT_B, 'logo-b'],
        ]);
    });

    it('should give up the remaining logos once the batch spends its budget', async () => {
        vi.useFakeTimers();
        try {
            mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A), metadata(MINT_B)]);
            mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6), parsedMint(6)] });

            const { getTokenInfosFromMetaplex, LOGO_BUDGET_MS } = await importSubject();
            mocks.fetchResource.mockImplementationOnce(async () => {
                vi.advanceTimersByTime(LOGO_BUDGET_MS);
                return jsonResource({ image: 'logo-a' });
            });

            const result = await getTokenInfosFromMetaplex([MINT_A, MINT_B], RPC);

            // The batch still answers with both mints — only the second one's logo is dropped.
            expect(mocks.fetchResource).toHaveBeenCalledTimes(1);
            expect(result.map(t => [t.address, t.logoURI])).toEqual([
                [MINT_A, 'logo-a'],
                [MINT_B, undefined],
            ]);
        } finally {
            vi.useRealTimers();
        }
    });

    it('should report no logo when the proxy fetcher throws', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });
        const failure = new Error('terminated');
        mocks.fetchResource.mockRejectedValueOnce(failure);
        const onError = vi.fn();

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC, { onError });

        expect(result).toMatchObject({ address: MINT_A, logoURI: undefined });
        expect(onError).toHaveBeenCalledWith(failure);
    });

    it('should report no logo and log a blocked address only through the proxy log policy', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });
        // What `fetchResource` returns for a private host.
        const context = { hostname: 'blocked.example', reason: 'private address 10.0.0.1' };
        const blocked = statusError(403, 'Hostname resolution blocked: private address 10.0.0.1', {
            code: 'ssrf-blocked',
            context,
        });
        mocks.fetchResource.mockResolvedValueOnce(err(blocked));
        const onError = vi.fn();

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC, { onError });

        expect(result).toMatchObject({ address: MINT_A, logoURI: undefined });
        expect(onError).not.toHaveBeenCalled();
        expect(Logger.warn).toHaveBeenCalledWith(
            '[api:metadata-proxy] Hostname resolution blocked (SSRF protection)',
            context,
        );
    });

    it('should ignore a non-JSON body rather than treat it as metadata', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });
        mocks.fetchResource.mockResolvedValueOnce(resource({ image: 'https://example.com/logo.png' }, 'text/html'));

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC);
        assert.isDefined(result);

        expect(result.logoURI).toBeUndefined();
    });

    it('should skip the off-chain read for a mint with no uri', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A, { uri: '' })]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC);
        assert.isDefined(result);

        expect(result.logoURI).toBeUndefined();
        expect(mocks.fetchResource).not.toHaveBeenCalled();
    });

    // `fetchResource` speaks only http(s), so an `ipfs://` uri handed to it straight would be
    // rejected as a blocked protocol and every IPFS-hosted mint would lose its logo. The browser
    // path already maps these through a gateway in `getProxiedUri`; this path must match it.
    it('should read an ipfs uri through the http gateway', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A, { uri: `ipfs://${VALID_CID}/meta.json` })]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });
        mocks.fetchResource.mockResolvedValueOnce(jsonResource({ image: 'https://example.com/logo.png' }));

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC);

        expect(mocks.fetchResource).toHaveBeenCalledWith(
            `https://ipfs.filebase.io/ipfs/${VALID_CID}/meta.json`,
            expect.anything(),
        );
        expect(result?.logoURI).toBe('https://example.com/logo.png');
    });

    it('should read an ipfs.io uri through the gateway', async () => {
        mocks.readMetadata.mockResolvedValueOnce([
            metadata(MINT_A, { uri: `https://ipfs.io/ipfs/${VALID_CID}/meta.json` }),
        ]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });
        mocks.fetchResource.mockResolvedValueOnce(jsonResource({ image: 'https://example.com/logo.png' }));

        const { getTokenInfosFromMetaplex } = await importSubject();
        await getTokenInfosFromMetaplex([MINT_A], RPC);

        expect(mocks.fetchResource).toHaveBeenCalledWith(
            `https://ipfs.filebase.io/ipfs/${VALID_CID}/meta.json`,
            expect.anything(),
        );
    });

    it('should skip the off-chain read for an ipfs uri with a malformed CID', async () => {
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A, { uri: 'ipfs://not-a-valid-cid' })]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC);

        expect(result).toMatchObject({ address: MINT_A, decimals: 6, logoURI: undefined, symbol: 'USDC' });
        expect(mocks.fetchResource).not.toHaveBeenCalled();
    });

    it('should skip the off-chain read for an unparseable uri', async () => {
        const onError = vi.fn();
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A, { uri: 'not-a-url' })]);
        mocks.getMultipleAccounts.mockResolvedValueOnce({ value: [parsedMint(6)] });

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC, { onError });
        assert.isDefined(result);

        expect(result.logoURI).toBeUndefined();
        expect(mocks.fetchResource).not.toHaveBeenCalled();
        // Junk on-chain data is not an app fault, and the NFT page maps `onError` to `Logger.error`.
        expect(onError).not.toHaveBeenCalled();
    });

    it('should report and return nothing when the metadata lookup throws', async () => {
        const onError = vi.fn();
        mocks.readMetadata.mockRejectedValueOnce(new Error('rpc exploded'));

        const { getTokenInfosFromMetaplex } = await importSubject();

        await expect(getTokenInfosFromMetaplex([MINT_A], RPC, { onError })).resolves.toEqual([]);
        expect(onError).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should keep the token when reading its decimals fails', async () => {
        const onError = vi.fn();
        mocks.readMetadata.mockResolvedValueOnce([metadata(MINT_A)]);
        mocks.getMultipleAccounts.mockRejectedValueOnce(new Error('rpc exploded'));

        const { getTokenInfosFromMetaplex } = await importSubject();
        const [result] = await getTokenInfosFromMetaplex([MINT_A], RPC, { onError });

        expect(result).toMatchObject({ address: MINT_A, decimals: 6 });
        expect(onError).toHaveBeenCalledWith(expect.any(Error));
    });
});
