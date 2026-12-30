'use client';

import { useContext, useMemo } from 'react';

import { clusterName, clusterTarget } from '../lib/cluster';
import { StateContext } from './cluster-provider';

export function useCluster() {
    const context = useContext(StateContext);
    if (!context) {
        throw new Error(`useCluster must be used within a ClusterProvider`);
    }
    const { provider, url } = clusterTarget(context.selection);
    // Keyed on the values, because `selection` can get a new identity while its endpoint stays the same.
    const target = useMemo(() => ({ provider, url }), [provider, url]);
    return {
        ...context,
        // Flattened so consumers that want only `cluster`, or only `endpoint`, read it directly. These
        // are copies of one selection and cannot disagree; anything needing both takes `selection` whole.
        ...context.selection,
        name: clusterName(context.selection.cluster),
        target,
        url,
    };
}
