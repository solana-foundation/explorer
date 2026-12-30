import { getRpc } from '@shared/lib/rpc';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Cluster, ClusterStatus } from '../../lib/cluster';
import { StateContext } from '../cluster-provider';
import { useSolanaRpc } from '../use-solana-rpc';

const DEVNET_RPC = 'https://devnet.rpc.address';

describe('useSolanaRpc', () => {
    beforeEach(() => {
        vi.stubEnv('NEXT_PUBLIC_DEVNET_RPC_URL', DEVNET_RPC);
        vi.stubEnv('NEXT_PUBLIC_RPC_PROVIDER_DEVNET_ENABLED', 'true');
    });

    afterEach(() => vi.unstubAllEnvs());

    // `getRpc` returns one client per target, so the identity shows which provider the hook asked for.
    it('should return the default client while the flag of the cluster is on', () => {
        const { result } = renderHook(() => useSolanaRpc(), { wrapper });

        expect(result.current).toBe(getRpc({ provider: 'default', url: DEVNET_RPC }));
    });
});

function wrapper({ children }: { children: ReactNode }) {
    return (
        <StateContext.Provider
            value={{
                connectableUrl: undefined,
                selection: { cluster: Cluster.Devnet },
                status: ClusterStatus.Connecting,
            }}
        >
            {children}
        </StateContext.Provider>
    );
}
