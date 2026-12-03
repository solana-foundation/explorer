import { address } from '@solana/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchSquadsVaultCheck, getSquadsVaultCheckUrl, SQUADS_VAULT_CHECK_TIMEOUT_MS } from '../vault-check-endpoint';

const VAULT = address('11111111111111111111111111111111');
const MULTISIG = 'Msig111111111111111111111111111111111111111';
const NETWORK_ERROR = new TypeError('fetch failed');

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('getSquadsVaultCheckUrl', () => {
    it('should build the isSquadV2 URL for the address', () => {
        expect(getSquadsVaultCheckUrl(VAULT)).toBe(
            'https://4fnetmviidiqkjzenwxe66vgoa0soerr.lambda-url.us-east-1.on.aws/isSquadV2/11111111111111111111111111111111',
        );
    });
});

describe('fetchSquadsVaultCheck', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        fetchMock.mockReset();
    });

    it('should request the vault check for the address with the vault check timeout', async () => {
        const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
        fetchMock.mockResolvedValue(Response.json({ isSquad: false }));

        await expect(fetchSquadsVaultCheck(VAULT)).resolves.toEqual({ kind: 'not-vault' });
        expect(timeoutSpy).toHaveBeenCalledWith(SQUADS_VAULT_CHECK_TIMEOUT_MS);
        expect(fetchMock).toHaveBeenCalledWith(
            getSquadsVaultCheckUrl(VAULT),
            expect.objectContaining({ signal: timeoutSpy.mock.results[0].value }),
        );
    });

    it('should release the body of a non-OK answer', async () => {
        const response = new Response('Bad Gateway', { status: 502 });
        fetchMock.mockResolvedValue(response);

        await expect(fetchSquadsVaultCheck(VAULT)).resolves.toEqual({
            kind: 'failed',
            reason: 'upstream-status',
            status: 502,
        });
        expect(response.bodyUsed).toBe(true);
    });

    it.each([
        [
            'a vault',
            () => Promise.resolve(Response.json({ isSquad: true, multisig: MULTISIG, version: 'v4' })),
            { kind: 'vault', vault: { isSquad: true, multisig: MULTISIG, version: 'v4' } },
        ],
        [
            'an address that is not a vault',
            () => Promise.resolve(Response.json({ isSquad: false })),
            { kind: 'not-vault' },
        ],
        [
            'an error body',
            () => Promise.resolve(Response.json({ error: 'Address not found' })),
            { error: 'Address not found', kind: 'failed', reason: 'upstream-error' },
        ],
        [
            'a body that is not JSON',
            () => Promise.resolve(new Response('<html>Bad Gateway</html>')),
            { kind: 'failed', reason: 'malformed-body' },
        ],
        [
            'JSON that is not a vault check response',
            () => Promise.resolve(Response.json({ isSquad: true, multisig: MULTISIG, version: 'v5' })),
            {
                body: { isSquad: true, multisig: MULTISIG, version: 'v5' },
                kind: 'failed',
                reason: 'invalid-response',
                validationError: expect.objectContaining({ path: ['version'] }),
            },
        ],
        [
            'a timeout',
            () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError')),
            { kind: 'failed', reason: 'timeout' },
        ],
        [
            'a network error',
            () => Promise.reject(NETWORK_ERROR),
            { error: NETWORK_ERROR, kind: 'failed', reason: 'unreachable' },
        ],
    ])('should classify %s', async (_, answerRequest, result) => {
        fetchMock.mockImplementation(answerRequest);

        await expect(fetchSquadsVaultCheck(VAULT)).resolves.toEqual(result);
    });
});
