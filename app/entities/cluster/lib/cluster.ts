import type { RpcTarget } from '@shared/lib/rpc';

import { DEFAULT_CUSTOM_URL, parseRpcEndpoint, type RpcEndpoint, rpcEndpoint } from './rpc-endpoint';
import {
    type ClusterTargets,
    customTarget,
    DEVNET_TARGETS,
    DEVNET_URL,
    EDGENET_TARGETS,
    EDGENET_URL,
    MAINNET_BETA_URL,
    MAINNET_TARGETS,
    TESTNET_TARGETS,
    TESTNET_URL,
} from './rpc-provider';

export { DEVNET_URL, EDGENET_URL, MAINNET_BETA_URL, TESTNET_URL };

export enum ClusterStatus {
    Connected,
    Connecting,
    Failure,
}

export enum Cluster {
    Mainnet,
    Testnet,
    Devnet,
    Custom,
    Edgenet,
}

export const CLUSTERS = [Cluster.Mainnet, Cluster.Testnet, Cluster.Devnet, Cluster.Edgenet, Cluster.Custom];

export type EnumerableCluster = Cluster.Mainnet | Cluster.Testnet | Cluster.Devnet;

/** Clusters whose feature-gate activation epochs Explorer records. Any other cluster has no history to enumerate. */
export const ENUMERABLE_CLUSTERS: readonly EnumerableCluster[] = [Cluster.Mainnet, Cluster.Testnet, Cluster.Devnet];

export function isEnumerableCluster(cluster: Cluster): cluster is EnumerableCluster {
    return (ENUMERABLE_CLUSTERS as readonly Cluster[]).includes(cluster);
}

type ClusterSlug = 'mainnet-beta' | 'testnet' | 'devnet' | 'custom' | 'edgenet';

export function clusterSlug(cluster: Cluster): ClusterSlug {
    switch (cluster) {
        case Cluster.Mainnet:
            return 'mainnet-beta';
        case Cluster.Testnet:
            return 'testnet';
        case Cluster.Devnet:
            return 'devnet';
        case Cluster.Custom:
            return 'custom';
        case Cluster.Edgenet:
            return 'edgenet';
    }
}

export function clusterName(cluster: Cluster): string {
    switch (cluster) {
        case Cluster.Mainnet:
            return 'Mainnet';
        case Cluster.Testnet:
            return 'Testnet';
        case Cluster.Devnet:
            return 'Devnet';
        case Cluster.Custom:
            return 'Custom';
        case Cluster.Edgenet:
            return 'Edgenet';
    }
}

// Same public mainnet RPC as `MAINNET_BETA_URL`, under the name wallets and dApps still link with.
export const MAINNET_BETA_ALIAS_URL = 'https://api.mainnet-beta.solana.com';

// Keyed by origin: each URL constant is a bare origin, so it matches `RpcEndpoint.origin` as is.
const PUBLIC_ENDPOINT_CLUSTERS = new Map<string, ServerCluster>([
    [MAINNET_BETA_URL, Cluster.Mainnet],
    [MAINNET_BETA_ALIAS_URL, Cluster.Mainnet],
    [TESTNET_URL, Cluster.Testnet],
    [DEVNET_URL, Cluster.Devnet],
    [EDGENET_URL, Cluster.Edgenet],
]);

/** The known cluster whose public RPC `url` points at, by origin; `undefined` for any other endpoint. */
export function clusterForPublicEndpoint(url: string): ServerCluster | undefined {
    const endpoint = parseRpcEndpoint(url);
    if (!endpoint) return undefined;
    return PUBLIC_ENDPOINT_CLUSTERS.get(endpoint.origin);
}

// Custom is the only cluster whose URL is not derivable; every other one resolves to a fixed configured
// URL and ignores a custom endpoint. Keeping the endpoint inside the Custom arm makes that the shape of
// the data, so no consumer has to re-derive "is this endpoint relevant?" for itself.
//
// `endpoint?: undefined` on the known-cluster arm lets consumers that want only `cluster` read it off a
// selection without narrowing first.
export type ClusterSelection =
    { cluster: ServerCluster; endpoint?: undefined } | { cluster: Cluster.Custom; endpoint: RpcEndpoint };

function clusterTargets(cluster: ServerCluster): ClusterTargets {
    switch (cluster) {
        case Cluster.Mainnet:
            return MAINNET_TARGETS;
        case Cluster.Testnet:
            return TESTNET_TARGETS;
        case Cluster.Devnet:
            return DEVNET_TARGETS;
        case Cluster.Edgenet:
            return EDGENET_TARGETS;
    }
}

/** The target the browser uses for a selection. Custom keeps its own endpoint and flag, and never reads a provider row. */
export function clusterTarget(selection: ClusterSelection): RpcTarget {
    if (selection.cluster === Cluster.Custom) return customTarget(selection.endpoint.href);
    return clusterTargets(selection.cluster).browserTarget();
}

export function clusterUrl(selection: ClusterSelection): string {
    return clusterTarget(selection).url;
}

/**
 * Pairs a cluster with a URL string, for callers that hold a string rather than an `RpcEndpoint`: tests,
 * stories, raw query params. Throws on a Custom cluster with an unusable URL, so pass only literals and
 * already-validated values. Code holding a parsed endpoint should write the selection directly.
 */
export function clusterSelection(cluster: Cluster, customUrl?: string): ClusterSelection {
    if (cluster !== Cluster.Custom) return { cluster };
    return { cluster, endpoint: rpcEndpoint(customUrl ?? DEFAULT_CUSTOM_URL) };
}

// The clusters the Explorer server may resolve to an endpoint. Custom is excluded on purpose: its URL
// is client-supplied, so resolving it server-side would let a caller aim our server at any host. The
// exclusion makes that a compile error instead of a per-route runtime guard.
export type ServerCluster = Exclude<Cluster, Cluster.Custom>;

export function serverClusterTarget(cluster: ServerCluster): RpcTarget {
    return clusterTargets(cluster).serverTarget();
}

export function serverClusterUrl(cluster: ServerCluster): string {
    return serverClusterTarget(cluster).url;
}

export function clusterFromSlug(slug: string): Cluster | undefined {
    return CLUSTERS.find(c => clusterSlug(c) === slug);
}

export const DEFAULT_CLUSTER = Cluster.Mainnet;
