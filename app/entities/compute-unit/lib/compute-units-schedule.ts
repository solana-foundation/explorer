import {
    getRequestedComputeUnits as getPackageRequestedComputeUnits,
    type ParsedTransaction,
    type RequestedComputeUnits,
} from '@explorer/parsers/transaction';
import { Cluster } from '@utils/cluster';

/** Maps the app's `Cluster` enum to the package's `ScheduleCluster` in one place. */
export function getRequestedComputeUnits(
    transaction: ParsedTransaction,
    { cluster, epoch }: { cluster: Cluster; epoch: bigint | undefined },
): RequestedComputeUnits {
    return getPackageRequestedComputeUnits(transaction, { cluster: toScheduleCluster(cluster), epoch });
}

// The package schedule has no edgenet column, and edgenet (like a custom endpoint) has no activation
// history to read, so both take the schedule's newest-rules fallback.
function toScheduleCluster(cluster: Cluster): 'custom' | 'devnet' | 'mainnet-beta' | 'testnet' {
    switch (cluster) {
        case Cluster.Mainnet:
            return 'mainnet-beta';
        case Cluster.Testnet:
            return 'testnet';
        case Cluster.Devnet:
            return 'devnet';
        case Cluster.Custom:
        case Cluster.Edgenet:
            return 'custom';
    }
}
