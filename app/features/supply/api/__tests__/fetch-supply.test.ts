import { Cluster } from '@utils/cluster';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchSupplyFromRoute } from '../fetch-supply';

describe('fetchSupplyFromRoute', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('should return the absence as a value when the route says that the cluster does not serve getSupply', async () => {
        vi.stubGlobal('fetch', async () => Response.json({ error: 'not supported' }, { status: 501 }));

        await expect(fetchSupplyFromRoute(Cluster.Devnet)).resolves.toEqual({ kind: 'unavailable' });
    });
});
