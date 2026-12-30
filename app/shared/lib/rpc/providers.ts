import { type Commitment, type createDefaultRpcTransport, isJsonRpcPayload, type SolanaRpcApi } from '@solana/kit';

import { optionalMethod } from './method-unavailable';
import { tokenAccountsFromIndex } from './token-accounts-from-index';

// Derived rather than imported: `RpcTransport` lives in `@solana/rpc-spec`, which the app does not
// depend on directly, and `@solana/kit` re-exports the factory but not the type.
export type SolanaRpcTransport = ReturnType<typeof createDefaultRpcTransport<string>>;

/** Wraps the transport for one method. It works below the typed client, so it cannot change a method's type. */
type MethodOverride = (send: SolanaRpcTransport) => SolanaRpcTransport;

export type RpcProvider = Partial<Record<keyof SolanaRpcApi, MethodOverride>>;

// A provider lists only the methods it handles differently, so an empty provider sends every request unchanged.
export const PROVIDERS = {
    adapting: {
        // Cloudbreak and local validators can leave out the optional methods.
        getSupply: optionalMethod,
        getTokenAccountsByOwner: send => confirmInsteadOfProcessed(tokenAccountsFromIndex(send)),
        getVoteAccounts: optionalMethod,
    },
    default: {},
} satisfies Record<string, RpcProvider>;

export type RpcProviderName = keyof typeof PROVIDERS;

/** A transport that applies the provider's override to the methods it lists, and sends the others untouched. */
export function withProvider(provider: RpcProvider, send: SolanaRpcTransport): SolanaRpcTransport {
    const overrides = new Map(Object.entries(provider).map(([method, override]) => [method, override(send)]));
    return config => {
        const overridden = isJsonRpcPayload(config.payload) ? overrides.get(config.payload.method) : undefined;
        return (overridden ?? send)(config);
    };
}

// RPC 2.0 refuses the `processed` commitment by default.
function confirmInsteadOfProcessed(send: SolanaRpcTransport): SolanaRpcTransport {
    return config => {
        const { payload } = config;
        if (!isJsonRpcPayload(payload) || !isList(payload.params)) return send(config);
        const params = payload.params.map(param =>
            isProcessed(param) ? { ...param, commitment: 'confirmed' satisfies Commitment } : param,
        );
        return send({ ...config, payload: { ...payload, params } });
    };
}

// `Array.isArray` alone narrows `unknown` to `any[]`.
function isList(value: unknown): value is readonly unknown[] {
    return Array.isArray(value);
}

function isProcessed(param: unknown): param is { commitment: 'processed' } {
    return typeof param === 'object' && param !== null && 'commitment' in param && param.commitment === 'processed';
}
