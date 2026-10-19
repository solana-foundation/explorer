'use client';

import { shouldUseDirectRpc } from '@entities/cluster/@x/idl';
import { useAtomValue } from 'jotai';
import { useMemo } from 'react';
import useSWRImmutable from 'swr/immutable';

import type { Cluster } from '@/app/utils/cluster';

import { fetchProgramIdls } from '../api/fetch-program-idls';
import { resolveProgramIdlsClient } from '../api/load-resolve-program-idls';
import { customIdlStoreAtom } from './custom-idl/custom-idl-store';
import { type CustomIdlRecord } from './custom-idl/types';
import { getOnChainIdls, getSelectedIdls, type OnChainIdl, type SourcedIdl } from './sourced-idl';

export type ProgramIdls = {
    /** `undefined` while the store loads, and while the on-chain IDLs load unless the custom IDL is selected. */
    idls: readonly SourcedIdl[] | undefined;
    /** Stays set while SWR retries, so `idls` can be `undefined` or `[]` with it. */
    error?: unknown;
    /** `undefined` while the on-chain IDLs load. */
    onChainIdls: readonly OnChainIdl[] | undefined;
    stored: { status: 'loading' } | { status: 'ready'; record: CustomIdlRecord | undefined } | { status: 'failed' };
};

/**
 * Resolves both IDLs a program exposes (PMP `idl` seed, Anchor PDA). `idls` holds the custom IDL alone
 * when it is selected, otherwise the on-chain IDLs in PMP-first order. The callers share one cached
 * resolution per program and cluster.
 *
 * Known public clusters use a single server route (`/api/idl-latest`) backed by `@solana/idl`, which
 * surfaces native-program IDLs via the fndn fallback authority. Custom / localhost clusters can't use
 * that route — the server has no route to a user's local validator — so `resolveProgramIdlsClient`
 * runs the *same* `@solana/idl` resolver in the browser against the user-supplied RPC URL, loaded via
 * dynamic `import()` so `@solana/idl`'s weight stays out of the bundle for the common known-cluster
 * path (which never resolves IDLs in the browser).
 *
 * `suspense` opts the read into React Suspense (the program-name label renders inside a boundary);
 * other callers leave it off.
 */
export function useProgramIdls(
    programId: string,
    url: string,
    cluster: Cluster,
    { suspense = false }: { suspense?: boolean } = {},
): ProgramIdls {
    const isCustom = shouldUseDirectRpc(cluster, url);

    const {
        data: serverIdls,
        error: serverError,
        isLoading: serverLoading,
    } = useSWRImmutable(
        !isCustom && (['program-idls', programId, cluster] as const),
        () => fetchProgramIdls(programId, cluster),
        // fetchProgramIdls throws on failure (rather than caching an empty result), so cap the
        // retries SWR makes before giving up on a persistently failing endpoint.
        { errorRetryCount: 3, suspense },
    );

    // Custom / local clusters: resolve client-side against the user's RPC. Keyed off `url` so a
    // different endpoint re-resolves; the key is `false` for known clusters so this never runs there
    // (no double-fetch, and the heavy `@solana/idl` chunk only loads when this branch is taken).
    const {
        data: customIdls,
        error: customError,
        isLoading: customLoading,
    } = useSWRImmutable(
        isCustom && (['program-idls-custom', programId, url] as const),
        () => resolveProgramIdlsClient({ programId, url }),
        // resolveProgramIdlsClient re-throws when nothing resolved and a source errored, so cap the
        // retries (matching the server path) before giving up on a persistently failing local RPC.
        { errorRetryCount: 3, suspense },
    );

    const onChainPair = isCustom ? customIdls : serverIdls;
    const isOnChainLoading = isCustom ? customLoading : serverLoading;
    const error: unknown = isCustom ? customError : serverError;

    const onChainIdls = useMemo(() => {
        if (isOnChainLoading) return undefined;
        return onChainPair ? getOnChainIdls(onChainPair) : [];
    }, [isOnChainLoading, onChainPair]);

    const store = useAtomValue(customIdlStoreAtom);
    const stored = useMemo<ProgramIdls['stored']>(() => {
        if (store.status === 'loading') return { status: 'loading' };
        if (store.status === 'ready') return { record: store.records.get(programId), status: 'ready' };
        return { status: 'failed' };
    }, [store, programId]);
    const idls = useMemo(() => {
        if (stored.status === 'loading') return undefined;
        const record = stored.status === 'ready' ? stored.record : undefined;
        if (record?.selected !== 'custom' && !onChainIdls) return undefined;
        return getSelectedIdls(onChainIdls ?? [], record);
    }, [stored, onChainIdls]);

    return { error, idls, onChainIdls, stored };
}
