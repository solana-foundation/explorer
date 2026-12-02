import { gen } from '@__fixtures__/gen';
import { Logger } from '@shared/lib/logger';
import { address } from '@solana/kit';
import { Cluster } from '@utils/cluster';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchSquadsMultisigLookup } from '../api/fetch-squads-multisig-lookup';
import { jsonResponse } from '../__fixtures__/squads-accounts';

const AUTHORITY = address(gen.address(1));
const MULTISIG = gen.address(2);

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('fetchSquadsMultisigLookup', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.clearAllMocks();
        fetchMock.mockReset();
    });

    it('should request the Explorer route on mainnet with a 10 second budget and return the multisig of a vault', async () => {
        const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
        fetchMock.mockResolvedValue(jsonResponse(200, { isSquad: true, multisig: MULTISIG, version: 'v3' }));

        await expect(fetchSquadsMultisigLookup(AUTHORITY, Cluster.Mainnet)).resolves.toEqual({
            isSquad: true,
            multisig: MULTISIG,
            version: 'v3',
        });
        expect(timeoutSpy).toHaveBeenCalledWith(10_000);
        expect(fetchMock).toHaveBeenCalledWith(
            `/api/squads-vault-check/${AUTHORITY}`,
            expect.objectContaining({ signal: timeoutSpy.mock.results[0].value }),
        );
    });

    it('should return null without a request on another cluster', async () => {
        await expect(fetchSquadsMultisigLookup(AUTHORITY, Cluster.Devnet)).resolves.toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should return null without a request when the program has no upgrade authority', async () => {
        await expect(fetchSquadsMultisigLookup(undefined, Cluster.Mainnet)).resolves.toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
        ['a failed vault check', () => Promise.resolve(jsonResponse(200, { isSquad: null }))],
        ['an address that is not a vault', () => Promise.resolve(jsonResponse(200, { isSquad: false }))],
    ])('should return null without a warning for %s', async (_, answerRequest) => {
        fetchMock.mockImplementation(answerRequest);

        await expect(fetchSquadsMultisigLookup(AUTHORITY, Cluster.Mainnet)).resolves.toBeNull();
        expect(Logger.warn).not.toHaveBeenCalled();
    });

    it('should return null and warn with the status for a route error', async () => {
        fetchMock.mockResolvedValue(jsonResponse(500, { error: 'Failed' }));

        await expect(fetchSquadsMultisigLookup(AUTHORITY, Cluster.Mainnet)).resolves.toBeNull();
        expect(Logger.warn).toHaveBeenCalledWith('[squads-multisig] Vault check route returned 500');
    });

    it('should return null and warn with the error for a network error', async () => {
        const error = new TypeError('Failed to fetch');
        fetchMock.mockRejectedValue(error);

        await expect(fetchSquadsMultisigLookup(AUTHORITY, Cluster.Mainnet)).resolves.toBeNull();
        expect(Logger.warn).toHaveBeenCalledWith('[squads-multisig] Vault check route request failed', { error });
    });
});
