import type { RpcTarget } from '@shared/lib/rpc';
import type { Rpc, SolanaRpcApi } from '@solana/kit';
import { describe, expectTypeOf, it } from 'vitest';

import { Cluster, clusterTarget, type ServerCluster, serverClusterTarget } from '../lib/cluster';
import type { ConnectableTarget, ConnectableUrl } from '../lib/connectable-url';
import type { ClusterTargets } from '../lib/rpc-provider';
import type { useCluster } from '../model/use-cluster';
import type { useSolanaRpc } from '../model/use-solana-rpc';

describe('cluster targets', () => {
    it('should give the browser a target', () => {
        expectTypeOf<ReturnType<typeof useCluster>['target']>().toEqualTypeOf<RpcTarget>();
        expectTypeOf(clusterTarget).returns.toEqualTypeOf<RpcTarget>();
    });

    it('should give the server a target', () => {
        expectTypeOf(serverClusterTarget).toEqualTypeOf<(cluster: ServerCluster) => RpcTarget>();
    });

    it('should refuse a server target for a Custom cluster', () => {
        // @ts-expect-error -- a visitor supplies this URL, so the server must not request it
        serverClusterTarget(Cluster.Custom);
    });

    it('should not show which switch chose the provider', () => {
        expectTypeOf<keyof ClusterTargets>().toEqualTypeOf<'browserTarget' | 'serverTarget'>();
        expectTypeOf<ReturnType<ClusterTargets['browserTarget']>>().toEqualTypeOf<RpcTarget>();
        expectTypeOf<ReturnType<ClusterTargets['serverTarget']>>().toEqualTypeOf<RpcTarget>();
    });
});

describe('ConnectableTarget', () => {
    it('should refuse a target whose URL has no consent', () => {
        expectTypeOf<RpcTarget>().not.toExtend<ConnectableTarget>();
        expectTypeOf<ConnectableTarget['url']>().toExtend<ConnectableUrl>();
    });

    it('should keep the named provider', () => {
        expectTypeOf<ConnectableTarget['provider']>().toEqualTypeOf<RpcTarget['provider']>();
    });
});

describe('useSolanaRpc', () => {
    it('should take no argument and return the client type of kit', () => {
        expectTypeOf<typeof useSolanaRpc>().toEqualTypeOf<() => Rpc<SolanaRpcApi>>();
    });
});
