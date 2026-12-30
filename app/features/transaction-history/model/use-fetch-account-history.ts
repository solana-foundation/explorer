'use client';

import { ActionType, FetchStatus } from '@providers/cache';
import { useCluster } from '@providers/cluster';
import { getOwn } from '@shared/lib/object';
import type { Address } from '@solana/kit';
import { Cluster } from '@utils/cluster';
import { fetchOnce } from '@utils/fetch-once';
import React from 'react';

import { Logger } from '@/app/shared/lib/logger';

import { fetchTokenTransferSources } from '../api/fetch-token-transfer-sources';
import { hasActiveFilters, type HistoryFilters } from '../lib/history-filters';
import { getFailedSignatures, getUnfetchedSignatures } from '../lib/listed-signatures';
import { reconcile } from '../lib/reconcile';
import type { AccountHistory } from '../lib/types';
import { isQueueKeyEnabled, useEnabledQueueKey } from './enabled-queue-keys';
import { fetchHistoryPage } from './fetch-history-page';
import {
    type Dispatch,
    DispatchContext,
    GenerationContext,
    InFlightContext,
    MethodSupportContext,
    SignaturesOnlyContext,
    StateContext,
} from './history-provider';
import { useResetAccountHistory } from './use-account-history';

export function useFetchAccountHistory(limit = 25, filters: HistoryFilters = {}) {
    const { cluster, url } = useCluster();
    const state = React.useContext(StateContext);
    const dispatch = React.useContext(DispatchContext);
    const inFlight = React.useContext(InFlightContext);
    const generations = React.useContext(GenerationContext);
    const signaturesOnly = React.useContext(SignaturesOnlyContext);
    const methodSupport = React.useContext(MethodSupportContext);
    if (!state || !dispatch || !inFlight || !generations || !signaturesOnly || !methodSupport) {
        throw new Error(`useFetchAccountHistory must be used within a HistoryProvider`);
    }
    const { markUnsupported } = methodSupport;
    const resetHistory = useResetAccountHistory();

    // Destructure into primitives so the callback identity tracks filter changes.
    const { slot, blockTime, status } = filters;
    const slotGte = slot?.gte;
    const slotLte = slot?.lte;
    const blockTimeGte = blockTime?.gte;
    const blockTimeLte = blockTime?.lte;

    return React.useCallback(
        (address: Address, refresh?: boolean) => {
            const activeFilters: HistoryFilters = {
                blockTime: { gte: blockTimeGte, lte: blockTimeLte },
                slot: { gte: slotGte, lte: slotLte },
                status,
            };
            const filtered = hasActiveFilters(activeFilters);

            // Latch entries are keyed by endpoint as well as address. Index coverage is a
            // property of the endpoint, and a request still in flight when the cluster changes
            // resolves against the new one: the provider has already cleared the set, and the
            // generation guard can't help because it resets to 0 at the same moment. Scoping
            // the key makes such a late write inert instead of skipping a working gTFA path on
            // the new endpoint.
            const latchKey = `${url}:${address}`;

            // The latch only governs the unfiltered path. getSignaturesForAddress can't honour
            // filters, so once a filter is active getTransactionsForAddress is the only method
            // that can answer it — reverting to the signatures path would render unfiltered
            // rows while the UI still shows the filter as applied. (The statically disabled
            // addresses are handled inside fetchHistoryPage, which is not filter-dependent.)
            const forceSignatures = signaturesOnly.has(latchKey) && !filtered;

            const cached = getOwn(state.entries, address);
            const cachedHistory = Boolean(cached?.data?.filtered) === filtered ? cached?.data : undefined;
            if (cached?.data && !cachedHistory) resetHistory(address);
            const isCurrent = createIsCurrent(generations, address);

            const common = {
                address,
                cachedHistory,
                cluster,
                dispatch,
                filters: activeFilters,
                forceSignatures,
                isCurrent,
                limit,
                onMethodNotFound: markUnsupported,
                // Recorded even when isCurrent() later rejects the page. A filter change
                // supersedes the request but not what it proved: the endpoint really does
                // return an empty gTFA page for this address, so the next unfiltered request
                // should still skip it. Cross-endpoint leakage is handled by latchKey above.
                onSignaturesOnly: () => signaturesOnly.add(latchKey),
                url,
            };

            const isLoadMore = !refresh && Boolean(cachedHistory?.fetched.length);
            if (isLoadMore && cachedHistory) {
                if (cachedHistory.foundOldest) return;

                // Cursor for the next page: paginationToken drives getTransactionsForAddress,
                // the trailing signature drives the getSignaturesForAddress fallback.
                const oldest = cachedHistory.fetched.at(-1)?.signature;
                if (oldest === undefined) return;
                fetchOnce(address, inFlight, () =>
                    fetchAccountHistory({
                        ...common,
                        append: true,
                        before: oldest,
                        paginationToken: cachedHistory.paginationToken,
                    }),
                ).catch(e => Logger.error(e));
            } else {
                fetchOnce(address, inFlight, () => fetchAccountHistory({ ...common, append: false })).catch(e =>
                    Logger.error(e),
                );
            }
        },
        [
            limit,
            slotGte,
            slotLte,
            blockTimeGte,
            blockTimeLte,
            status,
            state,
            dispatch,
            cluster,
            url,
            inFlight,
            generations,
            signaturesOnly,
            markUnsupported,
            resetHistory,
        ],
    );
}

export function useFetchUnfetchedTransactions(): (address: Address) => void {
    return useFetchListedTransactions(getUnfetchedSignatures);
}

export function useRetryFailedTransactions(): (address: Address) => void {
    return useFetchListedTransactions(getFailedSignatures);
}

function useFetchListedTransactions(select: (history: AccountHistory) => string[]): (address: Address) => void {
    const { cluster, url } = useCluster();
    const state = React.useContext(StateContext);
    const dispatch = React.useContext(DispatchContext);
    const inFlight = React.useContext(InFlightContext);
    const generations = React.useContext(GenerationContext);
    if (!state || !dispatch || !inFlight || !generations) {
        throw new Error(
            `useFetchUnfetchedTransactions and useRetryFailedTransactions must be used within a HistoryProvider`,
        );
    }

    return React.useCallback(
        (address: Address) => {
            const cached = getOwn(state.entries, address);
            const cachedHistory = cached?.data;
            if (!cached || !cachedHistory) return;
            const signatures = select(cachedHistory);
            if (signatures.length === 0) return;
            const isCurrent = createIsCurrent(generations, address);
            fetchOnce(address, inFlight, () =>
                fetchListedTransactions({
                    address,
                    cluster,
                    dispatch,
                    isCurrent,
                    signatures,
                    status: cached.status,
                    url,
                }),
            ).catch(e => Logger.error(e));
        },
        [cluster, dispatch, generations, inFlight, select, state, url],
    );
}

export function useEnableTransactionFetches(address: Address): void {
    const { url } = useCluster();
    useEnabledQueueKey(transactionFetchesKey(url, address));
}

function transactionFetchesKey(url: string, address: Address): string {
    return `history-transactions:${url}:${address}`;
}

function createIsCurrent(generations: Map<string, number>, address: Address): () => boolean {
    const generation = generations.get(address) ?? 0;
    return () => (generations.get(address) ?? 0) === generation;
}

type FetchAccountHistoryOptions = {
    dispatch: Dispatch;
    address: Address;
    cluster: Cluster;
    url: string;
    limit: number;
    paginationToken?: string | undefined;
    before?: string;
    filters: HistoryFilters;
    append: boolean;
    forceSignatures?: boolean;
    cachedHistory?: AccountHistory | undefined;
    // Returns false once this request has been superseded (e.g. by a filter change),
    // in which case its result is dropped rather than written into the cache.
    isCurrent?: () => boolean;
    onMethodNotFound?: () => void;
    // Called when this page proved the endpoint's getTransactionsForAddress index does not
    // cover the address, so the caller can latch it onto the signatures path.
    onSignaturesOnly?: () => void;
};

// Fetches one page and writes it into the cache. Owns status transitions and error
// reporting; `fetchHistoryPage` owns which RPC method answers the page.
async function fetchAccountHistory({
    dispatch,
    address,
    cluster,
    url,
    limit,
    paginationToken,
    before,
    filters,
    append,
    forceSignatures = false,
    cachedHistory,
    isCurrent = () => true,
    onMethodNotFound,
    onSignaturesOnly,
}: FetchAccountHistoryOptions) {
    dispatch({
        key: address,
        status: FetchStatus.Fetching,
        type: ActionType.Update,
        url,
    });

    let status;
    let history;

    try {
        const page = await fetchHistoryPage({
            address,
            before,
            filters,
            forceSignatures,
            limit,
            onMethodNotFound,
            paginationToken,
            url,
        });
        history = page.history;
        if (page.signaturesOnly) onSignaturesOnly?.();
        status = FetchStatus.Fetched;
    } catch (error) {
        if (cluster !== Cluster.Custom) {
            Logger.error(error, { url });
        }
        status = FetchStatus.FetchFailed;
    }

    // A newer request (e.g. triggered by a filter change) has taken over for this
    // address; discard this stale result so it can't overwrite the fresh cache.
    if (!isCurrent()) return;

    if (!history || !isQueueKeyEnabled(transactionFetchesKey(url, address))) {
        dispatch({ data: { append, history }, key: address, status, type: ActionType.Update, url });
        return;
    }

    dispatch({ data: { append, history }, key: address, status: FetchStatus.Fetching, type: ActionType.Update, url });

    await fetchListedTransactions({
        address,
        cluster,
        dispatch,
        isCurrent,
        signatures: getSignaturesToFetch({ append, cachedHistory, history }),
        status,
        url,
    });
}

async function fetchListedTransactions({
    address,
    cluster,
    dispatch,
    isCurrent,
    signatures,
    status,
    url,
}: {
    address: Address;
    cluster: Cluster;
    dispatch: Dispatch;
    isCurrent: () => boolean;
    signatures: string[];
    status: FetchStatus;
    url: string;
}): Promise<void> {
    dispatch({ key: address, status: FetchStatus.Fetching, type: ActionType.Update, url });

    await fetchTransactionsIntoCache({ address, cluster, dispatch, isCurrent, signatures, url });

    if (!isCurrent()) return;

    dispatch({ key: address, status, type: ActionType.Update, url });
}

function fetchTransactionsIntoCache({
    address,
    cluster,
    dispatch,
    isCurrent,
    signatures,
    url,
}: {
    address: Address;
    cluster: Cluster;
    dispatch: Dispatch;
    isCurrent: () => boolean;
    signatures: string[];
    url: string;
}): Promise<void> {
    return fetchTokenTransferSources({
        cluster,
        onSettled: (signature, result) => {
            if (!isCurrent()) return;
            dispatch({
                data: { result, signature },
                key: address,
                status: FetchStatus.Fetching,
                type: ActionType.Update,
                url,
            });
        },
        shouldRun: () => isCurrent() && isQueueKeyEnabled(transactionFetchesKey(url, address)),
        signatures,
        url,
    });
}

function getSignaturesToFetch({
    history,
    cachedHistory,
    append,
}: {
    history: AccountHistory;
    cachedHistory: AccountHistory | undefined;
    append: boolean;
}): string[] {
    const pageSignatures = history.fetched
        .map(({ signature }) => signature)
        .filter(signature => !cachedHistory?.tokenTransfersMap?.has(signature));
    const mergedHistory = reconcile(cachedHistory, { append, history });
    return [...new Set([...pageSignatures, ...(mergedHistory ? getUnfetchedSignatures(mergedHistory) : [])])];
}
