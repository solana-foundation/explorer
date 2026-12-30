import type { ConnectableTarget } from '@entities/cluster';
import type { Lamports } from '@solana/kit';
import type { Cluster } from '@utils/cluster';
import { describe, expectTypeOf, it } from 'vitest';

import type { fetchSupplyFromRoute, fetchSupplyFromRpc } from '../api/fetch-supply';
import type { SupplyState, useSupply } from '../model/use-supply';

type Answer = { kind: 'ready'; supply: Readonly<{ circulating: Lamports; total: Lamports }> } | { kind: 'unavailable' };

describe('supply', () => {
    it('should ask the endpoint through a target with consent, and answer with absence as a value', () => {
        expectTypeOf<typeof fetchSupplyFromRpc>().toEqualTypeOf<(target: ConnectableTarget) => Promise<Answer>>();
    });

    it('should answer the same from the route', () => {
        expectTypeOf<typeof fetchSupplyFromRoute>().toEqualTypeOf<(cluster: Cluster) => Promise<Answer>>();
    });

    it('should give the card a closed list of states, with a retry on a failure only', () => {
        expectTypeOf<SupplyState>().toEqualTypeOf<
            { kind: 'loading' } | { kind: 'failed'; retry: () => void } | Answer
        >();
        expectTypeOf<ReturnType<typeof useSupply>>().toEqualTypeOf<SupplyState>();
    });
});
