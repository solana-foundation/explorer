import { isJsonRpcPayload, isSolanaError, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR } from '@solana/kit';
import { array, is, nullable, string, type, unknown } from 'superstruct';

import type { SolanaRpcTransport } from './providers';

// The index refuses a larger page.
const INDEX_PAGE_LIMIT = 1000;
// `getMultipleAccounts` refuses more addresses in one call.
const ACCOUNTS_PER_CALL = 100;

const METHOD_NOT_FOUND = -32601;
const NOT_INDEXED = -32010;

const ProgramFilter = type({ programId: string() });
const IndexResponse = type({ result: type({ token_accounts: array(type({ address: string() })) }) });
const AccountsResponse = type({
    result: type({ context: unknown(), value: array(nullable(type({ owner: string() }))) }),
});
const ErrorResponse = type({ error: type({ code: unknown() }) });

/**
 * Answers `getTokenAccountsByOwner` from the token index (DAS `getTokenAccounts`) when the endpoint does not
 * serve it. The accounts are read with `getMultipleAccounts`, so the answer keeps the shape of the method.
 * Without a complete answer from the index, the caller gets the original failure.
 */
export function tokenAccountsFromIndex(send: SolanaRpcTransport): SolanaRpcTransport {
    return async <TResponse>(config: Parameters<SolanaRpcTransport>[0]): Promise<TResponse> => {
        let response: TResponse;
        try {
            response = await send<TResponse>(config);
        } catch (error) {
            // A refused method and a rate limit are both a 429, and a browser cannot tell them apart.
            if (!isTooManyRequests(error)) throw error;
            const indexed = await readFromIndex(send, config);
            if (!indexed) throw error;
            return indexed as TResponse;
        }
        if (!isUnavailable(response)) return response;
        const indexed = await readFromIndex(send, config);
        return indexed ? (indexed as TResponse) : response;
    };
}

async function readFromIndex(send: SolanaRpcTransport, config: Parameters<SolanaRpcTransport>[0]) {
    const { payload } = config;
    if (!isJsonRpcPayload(payload) || !Array.isArray(payload.params)) return undefined;
    const [owner, filter, options]: unknown[] = payload.params;
    if (!is(filter, ProgramFilter)) return undefined;

    const call = (method: string, params: unknown) =>
        send<unknown>({ ...config, payload: { ...payload, method, params } });
    try {
        const listed = await call('getTokenAccounts', {
            limit: INDEX_PAGE_LIMIT,
            options: { showZeroBalance: true },
            ownerAddress: owner,
        });
        if (!is(listed, IndexResponse)) return undefined;
        const addresses = listed.result.token_accounts.map(({ address }) => address);
        // A full page can hide more accounts, and a partial list would look complete.
        if (addresses.length >= INDEX_PAGE_LIMIT) return undefined;

        // An empty wallet still needs one call, because the answer carries the context of the node.
        const batches = chunk(addresses.length > 0 ? addresses : [owner]);
        const responses = await Promise.all(batches.map(batch => call('getMultipleAccounts', [batch, options])));
        if (!responses.every(response => is(response, AccountsResponse))) return undefined;

        const accounts = responses.flatMap(({ result }) => result.value);
        const value = accounts.flatMap((account, index) => {
            const pubkey = addresses.at(index);
            // The index also lists closed accounts, and accounts of both token programs.
            return pubkey && account?.owner === filter.programId ? [{ account, pubkey }] : [];
        });
        return { jsonrpc: payload.jsonrpc, result: { context: responses[0]?.result.context, value } };
    } catch {
        return undefined;
    }
}

function isUnavailable(response: unknown): boolean {
    if (!is(response, ErrorResponse)) return false;
    // The transport parses integers of a Solana method as bigint.
    const code = Number(response.error.code);
    return code === METHOD_NOT_FOUND || code === NOT_INDEXED;
}

function isTooManyRequests(error: unknown): boolean {
    return isSolanaError(error, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR) && error.context.statusCode === 429;
}

function chunk(items: readonly unknown[]): unknown[][] {
    return Array.from({ length: Math.ceil(items.length / ACCOUNTS_PER_CALL) }, (_, index) =>
        items.slice(index * ACCOUNTS_PER_CALL, (index + 1) * ACCOUNTS_PER_CALL),
    );
}
