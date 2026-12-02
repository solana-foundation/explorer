import { PublicKey } from '@solana/web3.js';
import { Cluster } from '@utils/cluster';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { TokenInfoHttpError, TokenInfoInvalidResponseError } from '../../lib/errors';
import type { TokenInfo } from '../../lib/types';
import { getTokenInfo, getTokenInfos } from '../fetch-token-mints';

const mockToken: TokenInfo = {
    address: PublicKey.default.toBase58(),
    decimals: 9,
    logoURI: null,
    name: 'Wrapped SOL',
    symbol: 'SOL',
    verified: true,
};

describe('getTokenInfos', () => {
    const originalFetch = global.fetch;

    beforeEach(() => {
        global.fetch = vi.fn();
    });

    afterEach(() => {
        global.fetch = originalFetch;
        vi.clearAllMocks();
    });

    it('should pass signal to fetch', async () => {
        const abortController = new AbortController();
        const mockResponse = { content: [mockToken] };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve(mockResponse),
            ok: true,
        } as Response);

        await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, {
            signal: abortController.signal,
        });

        expect(global.fetch).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                signal: abortController.signal,
            }),
        );
    });

    it('should pass next options to fetch', async () => {
        const nextOptions = { revalidate: 3600, tags: ['token-info'] };
        const mockResponse = { content: [mockToken] };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve(mockResponse),
            ok: true,
        } as Response);

        await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, {
            next: nextOptions,
        });

        expect(global.fetch).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                next: nextOptions,
            }),
        );
    });

    it('should call onError when fetch throws', async () => {
        const error = new Error('Network error');
        const onError = vi.fn();

        vi.mocked(global.fetch).mockRejectedValueOnce(error);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, {
            onError,
        });

        expect(onError).toHaveBeenCalledWith(error);
        expect(result).toEqual([]);
    });

    it('should return empty array for empty addresses', async () => {
        const result = await getTokenInfos([], Cluster.Mainnet, undefined);

        expect(global.fetch).not.toHaveBeenCalled();
        expect(result).toEqual([]);
    });

    it('should return empty array for unsupported cluster', async () => {
        const result = await getTokenInfos([mockToken.address], Cluster.Custom, undefined);

        expect(global.fetch).not.toHaveBeenCalled();
        expect(result).toEqual([]);
    });

    it('should call onError with TokenInfoHttpError when response is not ok', async () => {
        const onError = vi.fn();

        vi.mocked(global.fetch).mockResolvedValueOnce({
            ok: false,
            status: 500,
            statusText: 'Internal Server Error',
        } as Response);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, { onError });

        expect(onError).toHaveBeenCalledTimes(1);
        const call = onError.mock.calls[0];
        assert.isDefined(call);
        const error = call[0];
        expect(error).toBeInstanceOf(TokenInfoHttpError);
        expect(error.status).toBe(500);
        expect(error.statusText).toBe('Internal Server Error');
        expect(result).toEqual([]);
    });

    it.each([
        ['missing', {}],
        ['not an array', { content: { [mockToken.address]: mockToken } }],
    ])('should call onError with TokenInfoInvalidResponseError when content is %s', async (_label, body) => {
        const onError = vi.fn();

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve(body),
            ok: true,
        } as Response);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, { onError });

        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(TokenInfoInvalidResponseError);
        expect(result).toEqual([]);
    });

    // A batch is worth more than its worst entry: dropping one malformed token keeps the symbols
    // of every other mint in the transaction.
    it('should drop a malformed token, keep the rest, and report the drop', async () => {
        const onError = vi.fn();
        const malformed = { ...mockToken, decimals: '9' };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve({ content: [malformed, mockToken] }),
            ok: true,
        } as Response);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, { onError });

        expect(result).toEqual([mockToken]);
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(TokenInfoInvalidResponseError);
    });

    // UTL omits these keys rather than sending null for some tokens. Requiring them would drop the
    // token outright, losing the name and symbol over a missing logo — the failure this whole path
    // exists to prevent.
    it('should keep a token that omits logoURI, reporting the logo as null', async () => {
        const onError = vi.fn();
        const withoutLogo = { address: mockToken.address, decimals: 9, name: 'Wrapped SOL', symbol: 'SOL' };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve({ content: [withoutLogo] }),
            ok: true,
        } as Response);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, { onError });

        expect(result).toEqual([{ ...withoutLogo, logoURI: null, verified: false }]);
        expect(onError).not.toHaveBeenCalled();
    });

    it('should keep a token that omits decimals, reporting them as null', async () => {
        const onError = vi.fn();
        const withoutDecimals = { address: mockToken.address, logoURI: null, name: 'Wrapped SOL', symbol: 'SOL' };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve({ content: [withoutDecimals] }),
            ok: true,
        } as Response);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, { onError });

        expect(result).toEqual([{ ...withoutDecimals, decimals: null, verified: false }]);
        expect(onError).not.toHaveBeenCalled();
    });

    it('should set verified to false for a token that omits it', async () => {
        const onError = vi.fn();
        const withoutVerified = {
            address: mockToken.address,
            decimals: 9,
            logoURI: null,
            name: 'Wrapped SOL',
            symbol: 'SOL',
        };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve({ content: [withoutVerified] }),
            ok: true,
        } as Response);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined, { onError });

        expect(result).toEqual([{ ...mockToken, verified: false }]);
        expect(onError).not.toHaveBeenCalled();
    });

    it('should keep a token with extra fields and return only the TokenInfo fields', async () => {
        const withExtras = {
            ...mockToken,
            chainId: 101,
            extensions: { coingeckoId: 'wrapped-solana' },
            holders: 3,
            tags: ['lp-token'],
        };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve({ content: [withExtras] }),
            ok: true,
        } as Response);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined);

        expect(result).toEqual([mockToken]);
    });

    it('should return tokens on successful response', async () => {
        const mockResponse = { content: [mockToken] };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve(mockResponse),
            ok: true,
        } as Response);

        const result = await getTokenInfos([mockToken.address], Cluster.Mainnet, undefined);

        expect(result).toEqual([mockToken]);
    });
});

describe('getTokenInfo', () => {
    const originalFetch = global.fetch;

    beforeEach(() => {
        global.fetch = vi.fn();
    });

    afterEach(() => {
        global.fetch = originalFetch;
        vi.clearAllMocks();
    });

    it('should return single token', async () => {
        const mockResponse = { content: [mockToken] };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve(mockResponse),
            ok: true,
        } as Response);

        const result = await getTokenInfo(mockToken.address, Cluster.Mainnet);

        expect(result).toEqual(mockToken);
    });

    it('should return undefined when token not found', async () => {
        const mockResponse = { content: [] };

        vi.mocked(global.fetch).mockResolvedValueOnce({
            json: () => Promise.resolve(mockResponse),
            ok: true,
        } as Response);

        const result = await getTokenInfo(mockToken.address, Cluster.Mainnet);

        expect(result).toBeUndefined();
    });
});
