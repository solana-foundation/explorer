// Deliberately no 'use client': route handlers call this too, and the directive turns those calls
// into a client-reference error at runtime.
import { createDefaultRpcTransport, createSolanaRpcFromTransport, type Rpc, type SolanaRpcApi } from '@solana/kit';

import { getOwn } from '../object';
import { withApiVersionBreadcrumbs } from './api-version';
import { PROVIDERS, type RpcProviderName, type SolanaRpcTransport, withProvider } from './providers';

// Not `ReturnType<typeof createSolanaRpc>`: that resolves against the branded-cluster-URL overload
// and yields a union that no narrower rpc parameter accepts.
export type SolanaRpc = Rpc<SolanaRpcApi>;

/** An endpoint and the provider that serves it. */
export type RpcTarget = { provider: RpcProviderName; url: string };

// Generous bound relative to real usage (a handful of known clusters plus the occasional custom URL);
// it only exists so free-form custom endpoints can't grow the cache without limit.
export const MAX_CACHED_RPCS = 25;

const rpcByTarget = new Map<string, SolanaRpc>();

// One rpc client per target: two providers behind one URL get separate clients. The client is a stateless
// transport wrapper, so every caller can share it, and the stable identity lets React hooks and effects
// depend on the rpc without re-firing.
// A cached target is a pure read, so calling this during render never reorders or evicts anything.
// A bare URL gets the default provider.
export function getRpc(target: string | RpcTarget): SolanaRpc {
    const { provider, url }: RpcTarget = typeof target === 'string' ? { provider: 'default', url: target } : target;
    // By value, because callers build equal targets as separate objects.
    const key = JSON.stringify([provider, url]);
    const cached = rpcByTarget.get(key);
    if (cached) return cached;

    const rpc = createRpc({ provider, url });
    if (rpcByTarget.size >= MAX_CACHED_RPCS) {
        // Map iteration order is insertion order, so this drops the oldest entry.
        rpcByTarget.delete(rpcByTarget.keys().next().value as string);
    }
    rpcByTarget.set(key, rpc);
    return rpc;
}

/**
 * A client of the default provider whose every request carries `abortSignal`.
 *
 * Deliberately uncached, unlike `getRpc`: a signal belongs to one caller's deadline, not to an endpoint.
 * @param url - The RPC endpoint
 * @param abortSignal - Fires on the caller's deadline, cancelling every request this client has in flight
 */
export function createAbortableRpc(url: string, abortSignal: AbortSignal): SolanaRpc {
    return createRpc({ provider: 'default', url }, abortSignal);
}

function createRpc({ provider, url }: RpcTarget, abortSignal?: AbortSignal): SolanaRpc {
    const transport = withApiVersionBreadcrumbs({ provider, url }, createDefaultRpcTransport<string>({ url }));
    // Below the provider, so a request that an override adds carries the signal too.
    const send = abortSignal ? withAbortSignal(transport, abortSignal) : transport;
    return createSolanaRpcFromTransport(withProvider(getOwn(PROVIDERS, provider), send));
}

/** A transport that adds `abortSignal` to every request, keeping any signal the request already carried. */
export function withAbortSignal(transport: SolanaRpcTransport, abortSignal: AbortSignal): SolanaRpcTransport {
    return config =>
        transport({
            ...config,
            signal: config.signal ? AbortSignal.any([config.signal, abortSignal]) : abortSignal,
        });
}
