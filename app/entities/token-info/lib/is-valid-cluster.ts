import { getChainId } from '@entities/chain-id/@x/token-info';
import type { Cluster } from '@utils/cluster';

type SupportedCluster = Extract<Cluster, Cluster.Mainnet | Cluster.Testnet | Cluster.Devnet | Cluster.Custom>;

export function isValidCluster(value: unknown, genesisHash?: string): value is SupportedCluster {
    return typeof value === 'number' && getChainId(value as Cluster, genesisHash) !== undefined;
}
