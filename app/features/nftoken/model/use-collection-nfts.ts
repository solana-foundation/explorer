import 'client-only';

import { type ConnectableUrl, useCluster } from '@entities/cluster';
import type { Address } from '@solana/kit';
import useSWRImmutable from 'swr/immutable';

import { Logger } from '@/app/shared/lib/logger';

import { type CollectionNftsAnswer, fetchCollectionNfts } from '../api/fetch-collection-nfts';
import { ERROR_RETRY_COUNT } from './swr-options';

export type CollectionNftsState =
    { kind: 'loading' } | (CollectionNftsAnswer & { refreshing: boolean; refreshFailed: boolean }) | { kind: 'failed' };

export function useCollectionNfts(collection: Address): CollectionNftsState & { refresh: () => void } {
    const { connectableUrl, target } = useCluster();

    const { data, error, isValidating, mutate } = useSWRImmutable(
        connectableUrl && (['nftoken-collection-nfts', connectableUrl, collection] as const),
        ([, url, collection]: readonly ['nftoken-collection-nfts', ConnectableUrl, Address]) =>
            fetchCollectionNfts({ ...target, url }, collection),
        { errorRetryCount: ERROR_RETRY_COUNT, onError: error => Logger.error(error, { collection }) },
    );
    const refresh = () => {
        if (!isValidating) void mutate();
    };

    if (data) return { ...data, refresh, refreshFailed: error !== undefined, refreshing: isValidating };
    if (error) return { kind: 'failed', refresh };
    return { kind: 'loading', refresh };
}
