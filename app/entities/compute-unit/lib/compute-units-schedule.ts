import {
    getRequestedComputeUnits as getPackageRequestedComputeUnits,
    type ParsedTransaction,
    type RequestedComputeUnits,
} from '@explorer/parsers/transaction';
import { type Cluster, clusterSlug } from '@utils/cluster';

/** Maps the app's `Cluster` enum to the package's `ScheduleCluster` in one place. */
export function getRequestedComputeUnits(
    transaction: ParsedTransaction,
    { cluster, epoch }: { cluster: Cluster; epoch: bigint | undefined },
): RequestedComputeUnits {
    return getPackageRequestedComputeUnits(transaction, { cluster: clusterSlug(cluster), epoch });
}
