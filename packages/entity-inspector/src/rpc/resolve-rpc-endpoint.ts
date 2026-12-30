import type { SupportedCluster } from '../config.js';
import { ns } from '../logger.js';

// The config map is always fully populated (app-side defaults) — this is the typed seam the RPC layer reads through.
export function resolveRpcEndpoint(cluster: SupportedCluster, rpcEndpoints: Record<SupportedCluster, string>): string {
    return rpcEndpoints[cluster];
}

export function assertValidRpcEndpoint(cluster: SupportedCluster, endpoint: string): void {
    // Names the cluster, never the endpoint: undici reports an unparseable one as
    // `Failed to parse URL from <url>`, which puts a key-bearing URL straight into the logs.
    if (!URL.canParse(endpoint)) {
        throw new Error(ns(`rpcEndpoints[${cluster}] is not a valid URL`));
    }
}
