import type { RpcProviderName, RpcTarget } from '@shared/lib/rpc';
import { isEnvEnabled } from '@utils/env';

export const MAINNET_BETA_URL = 'https://api.mainnet.solana.com';
export const TESTNET_URL = 'https://api.testnet.solana.com';
export const DEVNET_URL = 'https://api.devnet.solana.com';
export const EDGENET_URL = 'https://edgenet.solana.com';

// On localhost we use the default public Solana RPCs (e.g. api.mainnet.solana.com)
// unless custom ones (server + client) are specified via env vars.
// In deployed environments (production/preview) we rewrite to the explorer-api subdomain
// so the request goes to our own RPC instance.
//
// Custom RPC endpoints are configured via env vars in two tiers:
//   NEXT_PUBLIC_*_RPC_URL — exposed to the browser (clusterUrl).
//   *_RPC_URL             — server-only, used by SSR / API routes (serverClusterUrl).
//
// For production/preview deploys only the server-side var (*_RPC_URL) matters:
// the public one is auto-derived from the default constants + modifyUrl,
// so there is no need to set it.
// For custom RPCs that differ from the defaults you must set both:
// NEXT_PUBLIC_*_RPC_URL (client) and *_RPC_URL (server).
const modifyUrl = (url: string): string => {
    if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
        return url;
    } else {
        return url.replace('api', 'explorer-api');
    }
};

/** The targets of one cluster. A caller gets a target and cannot ask which flag chose it. */
export type ClusterTargets = { browserTarget: () => RpcTarget; serverTarget: () => RpcTarget };

type ProviderRow = {
    // Getters, so the browser never reads a server-only variable.
    browser: () => string;
    server: () => string;
    /** The provider flag of the cluster. It changes the provider, never the URL. */
    isAdapting?: () => boolean;
};

// `||`, not `??`, in every `browser` getter: a var set to `""` is a blank setting rather than an endpoint,
// and an empty string reaches every consumer as "no endpoint decided yet" and waits there for good.
export const MAINNET_TARGETS = clusterTargets({
    browser: () => process.env.NEXT_PUBLIC_MAINNET_RPC_URL || modifyUrl(MAINNET_BETA_URL),
    isAdapting: () => isEnvEnabled(process.env.NEXT_PUBLIC_RPC_PROVIDER_MAINNET_ENABLED),
    server: () => process.env.MAINNET_RPC_URL ?? modifyUrl(MAINNET_BETA_URL),
});

export const TESTNET_TARGETS = clusterTargets({
    browser: () => process.env.NEXT_PUBLIC_TESTNET_RPC_URL || modifyUrl(TESTNET_URL),
    isAdapting: () => isEnvEnabled(process.env.NEXT_PUBLIC_RPC_PROVIDER_TESTNET_ENABLED),
    server: () => process.env.TESTNET_RPC_URL ?? modifyUrl(TESTNET_URL),
});

export const DEVNET_TARGETS = clusterTargets({
    browser: () => process.env.NEXT_PUBLIC_DEVNET_RPC_URL || modifyUrl(DEVNET_URL),
    isAdapting: () => isEnvEnabled(process.env.NEXT_PUBLIC_RPC_PROVIDER_DEVNET_ENABLED),
    server: () => process.env.DEVNET_RPC_URL ?? modifyUrl(DEVNET_URL),
});

// No `modifyUrl`: there is no `explorer-edgenet` proxy, so the public endpoint is used as is.
export const EDGENET_TARGETS = clusterTargets({
    browser: () => process.env.NEXT_PUBLIC_EDGENET_RPC_URL || EDGENET_URL,
    server: () => process.env.EDGENET_RPC_URL || EDGENET_URL,
});

/** The target of a visitor's own endpoint. Its flag is separate, because the endpoint belongs to no public cluster. */
export function customTarget(url: string): RpcTarget {
    return { provider: providerFor(isEnvEnabled(process.env.NEXT_PUBLIC_RPC_PROVIDER_CUSTOM_ENABLED)), url };
}

function clusterTargets({ browser, isAdapting, server }: ProviderRow): ClusterTargets {
    const provider = () => providerFor(isAdapting?.() ?? false);
    return {
        browserTarget: () => ({ provider: provider(), url: browser() }),
        serverTarget: () => ({ provider: provider(), url: server() }),
    };
}

function providerFor(isAdapting: boolean): RpcProviderName {
    return isAdapting ? 'adapting' : 'default';
}
