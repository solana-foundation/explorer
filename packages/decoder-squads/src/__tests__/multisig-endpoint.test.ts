import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchSquadsVaultCheck, getSquadsMultisigUrl, SQUADS_VAULT_CHECK_TIMEOUT_MS } from '../multisig-endpoint';
import {
    V3_MULTISIG,
    V3_VAULT,
    V3_VAULT_RESPONSE,
    V4_MULTISIG,
    V4_VAULT,
    V4_VAULT_RESPONSE,
    VAULT_NOT_FOUND_RESPONSE,
} from './vault-check-fixtures';

const NETWORK_ERROR = new TypeError('fetch failed');

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('getSquadsMultisigUrl', () => {
    it('should build the multisig lookup URL for the address', () => {
        expect(getSquadsMultisigUrl(V4_VAULT)).toBe(
            'https://partner.multisig-api.squads.xyz/multisig/8jj7zJgdr5bDndc7evM74FMGwzLPmd4u4QxNzFi1BMai',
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
        fetchMock.mockResolvedValue(Response.json(VAULT_NOT_FOUND_RESPONSE, { status: 400 }));

        await expect(fetchSquadsVaultCheck(V4_VAULT)).resolves.toEqual({ kind: 'not-vault' });
        expect(timeoutSpy).toHaveBeenCalledWith(SQUADS_VAULT_CHECK_TIMEOUT_MS);
        expect(fetchMock).toHaveBeenCalledWith(
            getSquadsMultisigUrl(V4_VAULT),
            expect.objectContaining({ signal: timeoutSpy.mock.results[0].value }),
        );
    });

    it.each([
        ['400', () => Response.json(VAULT_NOT_FOUND_RESPONSE, { status: 400 }), { kind: 'not-vault' }],
        [
            '502',
            () => new Response('Bad Gateway', { status: 502 }),
            { kind: 'failed', reason: 'upstream-status', status: 502 },
        ],
    ])('should release the body of a %s answer', async (_, createResponse, result) => {
        const response = createResponse();
        fetchMock.mockResolvedValue(response);

        await expect(fetchSquadsVaultCheck(V4_VAULT)).resolves.toEqual(result);
        expect(response.bodyUsed).toBe(true);
    });

    it.each([
        [
            'a v4 vault',
            V4_VAULT,
            () => Promise.resolve(Response.json(V4_VAULT_RESPONSE)),
            { kind: 'vault', vault: { isSquad: true, multisig: V4_MULTISIG, version: 'v4' } },
        ],
        [
            'a v3 vault',
            V3_VAULT,
            () => Promise.resolve(Response.json(V3_VAULT_RESPONSE)),
            { kind: 'vault', vault: { isSquad: true, multisig: V3_MULTISIG, version: 'v3' } },
        ],
        [
            'a multisig address as not a vault',
            V4_MULTISIG,
            () => Promise.resolve(Response.json(V4_VAULT_RESPONSE)),
            { kind: 'not-vault' },
        ],
        [
            'an address that is not a vault',
            V4_VAULT,
            () => Promise.resolve(Response.json(VAULT_NOT_FOUND_RESPONSE, { status: 400 })),
            { kind: 'not-vault' },
        ],
        [
            'a body that is not JSON',
            V4_VAULT,
            () => Promise.resolve(new Response('<html>Bad Gateway</html>')),
            { kind: 'failed', reason: 'malformed-body' },
        ],
        [
            'JSON that is not a multisig response',
            V4_VAULT,
            () => Promise.resolve(Response.json({ ...V4_VAULT_RESPONSE, metadata: { version: 'v5' } })),
            {
                body: { ...V4_VAULT_RESPONSE, metadata: { version: 'v5' } },
                kind: 'failed',
                reason: 'invalid-response',
                validationError: expect.objectContaining({ path: ['metadata', 'version'] }),
            },
        ],
        [
            'a timeout',
            V4_VAULT,
            () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError')),
            { kind: 'failed', reason: 'timeout' },
        ],
        [
            'a network error',
            V4_VAULT,
            () => Promise.reject(NETWORK_ERROR),
            { error: NETWORK_ERROR, kind: 'failed', reason: 'unreachable' },
        ],
    ])('should classify %s', async (_, requestedAddress, answerRequest, result) => {
        fetchMock.mockImplementation(answerRequest);

        await expect(fetchSquadsVaultCheck(requestedAddress)).resolves.toEqual(result);
    });
});
