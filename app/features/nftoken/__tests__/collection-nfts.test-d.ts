import type { ConnectableTarget } from '@entities/cluster';
import type { Address } from '@solana/kit';
import { describe, expectTypeOf, it } from 'vitest';

import type { CollectionNftsAnswer, fetchCollectionNfts } from '../api/fetch-collection-nfts';
import type { NftokenNftAccount } from '../lib/nftoken-accounts';

describe('fetchCollectionNfts', () => {
    it('should ask the endpoint through a target with consent', () => {
        expectTypeOf<typeof fetchCollectionNfts>().toEqualTypeOf<
            (target: ConnectableTarget, collection: Address) => Promise<CollectionNftsAnswer>
        >();
    });

    it('should answer with a closed list of outcomes', () => {
        expectTypeOf<CollectionNftsAnswer>().toEqualTypeOf<
            | { kind: 'loaded'; nfts: NftokenNftAccount[]; undecodableCount: number }
            | { kind: 'unsupported' }
            | { kind: 'refused' }
        >();
    });
});
