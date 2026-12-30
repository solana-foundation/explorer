import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { Cluster, clusterSelection, ClusterStatus } from '../../lib/cluster';
import { StateContext } from '../cluster-provider';
import { useCluster } from '../use-cluster';

describe('useCluster', () => {
    // Fetch callbacks depend on `target`, so a new identity for one endpoint would repeat their requests.
    it('should keep one target while a new selection names the same endpoint', () => {
        const { rerender, result } = renderHook(() => useCluster(), { wrapper });
        const first = result.current;

        rerender();

        expect(result.current.selection).not.toBe(first.selection);
        expect(result.current.target).toBe(first.target);
        expect(result.current.target).toEqual({ provider: 'default', url: 'https://custom.rpc.address' });
    });
});

function wrapper({ children }: { children: ReactNode }) {
    const selection = clusterSelection(Cluster.Custom, 'https://custom.rpc.address');
    return (
        <StateContext.Provider value={{ connectableUrl: undefined, selection, status: ClusterStatus.Connecting }}>
            {children}
        </StateContext.Provider>
    );
}
