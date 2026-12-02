import { gen } from '@__fixtures__/gen';
import { getSquadsVaultCheckUrl, SQUADS_VAULT_CHECK_TIMEOUT_MS } from '@explorer/decoder-squads/vault-check-endpoint';
import { address } from '@solana/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../__fixtures__/squads-accounts';
import { fetchSquadsVaultCheck } from '../api/fetch-squads-vault-check';

const VAULT = address(gen.address(1));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('fetchSquadsVaultCheck', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        fetchMock.mockReset();
    });

    it('should request the vault check for the address with the vault check timeout', async () => {
        const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
        fetchMock.mockResolvedValue(jsonResponse(200, { isSquad: false }));

        await fetchSquadsVaultCheck(VAULT);

        expect(timeoutSpy).toHaveBeenCalledWith(SQUADS_VAULT_CHECK_TIMEOUT_MS);
        expect(fetchMock).toHaveBeenCalledWith(
            getSquadsVaultCheckUrl(VAULT),
            expect.objectContaining({ signal: timeoutSpy.mock.results[0].value }),
        );
    });
});
