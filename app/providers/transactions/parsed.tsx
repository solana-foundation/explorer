'use client';

import { fetchTransactionDetails, type TransactionWithMeta } from '@entities/transaction-data';
import * as Cache from '@providers/cache';
import { ActionType, FetchStatus } from '@providers/cache';
import { useCacheEntry } from '@providers/cache-entry';
import { useCluster } from '@providers/cluster';
import type { TransactionSignature } from '@solana/web3.js';
import { Cluster } from '@utils/cluster';
import React from 'react';

import { Logger } from '@/app/shared/lib/logger';

export interface Details {
    transactionWithMeta?: TransactionWithMeta | null | undefined;
}

type State = Cache.State<Details>;
type Dispatch = Cache.Dispatch<Details>;

export const StateContext = React.createContext<State | undefined>(undefined);
export const DispatchContext = React.createContext<Dispatch | undefined>(undefined);

type DetailsProviderProps = { children: React.ReactNode };
export function DetailsProvider({ children }: DetailsProviderProps) {
    const { url } = useCluster();
    const [state, dispatch] = Cache.useReducer<Details>(url);

    React.useEffect(() => {
        dispatch({ type: ActionType.Clear, url });
    }, [dispatch, url]);

    return (
        <StateContext.Provider value={state}>
            <DispatchContext.Provider value={dispatch}>{children}</DispatchContext.Provider>
        </StateContext.Provider>
    );
}

async function fetchDetails(dispatch: Dispatch, signature: TransactionSignature, cluster: Cluster, url: string) {
    dispatch({
        key: signature,
        status: FetchStatus.Fetching,
        type: ActionType.Update,
        url,
    });

    let fetchStatus;
    let transactionWithMeta;
    try {
        transactionWithMeta = await fetchTransactionDetails(url, signature);
        fetchStatus = FetchStatus.Fetched;
    } catch (error) {
        if (cluster !== Cluster.Custom) {
            Logger.error(error, { url });
        }
        fetchStatus = FetchStatus.FetchFailed;
    }
    dispatch({
        data: { transactionWithMeta },
        key: signature,
        status: fetchStatus,
        type: ActionType.Update,
        url,
    });
}

export function useFetchTransactionDetails() {
    const dispatch = React.useContext(DispatchContext);
    if (!dispatch) {
        throw new Error(`useFetchTransactionDetails must be used within a TransactionsProvider`);
    }

    const { cluster, url } = useCluster();
    return React.useCallback(
        (signature: TransactionSignature) => {
            url && fetchDetails(dispatch, signature, cluster, url);
        },
        [dispatch, cluster, url],
    );
}

export function useTransactionDetails(
    signature: TransactionSignature | undefined,
): Cache.CacheEntry<Details> | undefined {
    const context = React.useContext(StateContext);

    if (!context) {
        throw new Error(`useTransactionDetails must be used within a TransactionsProvider`);
    }

    return useCacheEntry(context.entries, signature);
}

export type TransactionDetailsCache = {
    [key: string]: Cache.CacheEntry<Details>;
};
export function useTransactionDetailsCache(): TransactionDetailsCache {
    const context = React.useContext(StateContext);

    if (!context) {
        throw new Error(`useTransactionDetailsCache must be used within a TransactionsProvider`);
    }

    return context.entries;
}
