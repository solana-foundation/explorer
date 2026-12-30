// On-chain IDL resolution seam over @explorer/idl-decode: one fetch across the publications
// (PMP canonical → fndn fallback → anchor PDA) with the winning source attributed by the package.
import {
    getIdlStandard,
    IDL_ERROR__IDL_ADDRESS_MISMATCH,
    IDL_ERROR__IDL_FETCH_FAILED,
    IDL_ERROR__IDL_NOT_FOUND,
    IDL_ERROR__IDL_PARSE_FAILED,
    type IdlClient,
    type IdlError,
} from '@explorer/idl-decode';
import {
    type PublishedIdlClient,
    fetchOnChainIdlClient,
    type IdlFetcherRpc,
    IdlSource,
} from '@explorer/idl-decode/fetch';
import { toSafeError } from '@explorer/utils';
import { createSolanaRpc } from '@solana/kit';

import type { SupportedCluster } from '../config.js';
import { type InspectorLogger, ns } from '../logger.js';
import { RPC_REQUEST_TIMEOUT_MS } from '../shared/constants.js';
import { resolveRpcEndpoint } from '../rpc/resolve-rpc-endpoint.js';
import { raceWithTimeout } from '../rpc/timeout.js';
import { PROGRAMS_WITHOUT_ANCHOR_IDL } from './programs-without-anchor-idl.js';
import type { IdlDiscoveryResult, IdlSourceWire } from './types.js';

export type ResolveIdlClient = (programAddress: string, cluster: SupportedCluster) => Promise<IdlClient | null>;

export type ProgramIdlDiscovery = {
    client: IdlClient | null;
    discovery: IdlDiscoveryResult;
};

export type DiscoverProgramIdl = (programAddress: string, cluster: SupportedCluster) => Promise<ProgramIdlDiscovery>;

// kit brands its inputs; the fetcher only needs the GetAccountInfo surface of the full client.
function createIdlRpc(cluster: SupportedCluster, rpcEndpoints: Record<SupportedCluster, string>): IdlFetcherRpc {
    return createSolanaRpc(resolveRpcEndpoint(cluster, rpcEndpoints));
}

type FetchOutcome =
    | { fetched: PublishedIdlClient }
    | { error: IdlError; hasFailedRead: boolean }
    | { rejected: unknown };

async function fetchOnChain(programAddress: string, rpc: IdlFetcherRpc): Promise<FetchOutcome> {
    let hasFailedRead = false;
    // `IDL_ERROR__IDL_FETCH_FAILED` also covers corrupt PMP bytes, so only the reads tell an outage from them.
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the IDL fetchers read accounts and nothing else
    const trackedRpc = {
        getAccountInfo: (...args: Parameters<IdlFetcherRpc['getAccountInfo']>) => ({
            send: async (options?: { abortSignal?: AbortSignal }) => {
                try {
                    return await rpc.getAccountInfo(...args).send(options);
                } catch (error) {
                    hasFailedRead = true;
                    throw error;
                }
            },
        }),
    } as unknown as IdlFetcherRpc;
    try {
        // The signal binds the account reads only: a url-sourced PMP payload goes through global
        // fetch, so the race is what keeps that leg from stalling the whole response.
        const [error, fetched] = await raceWithTimeout(
            fetchOnChainIdlClient(programAddress, {
                abortSignal: AbortSignal.timeout(RPC_REQUEST_TIMEOUT_MS),
                anchor: !PROGRAMS_WITHOUT_ANCHOR_IDL.has(programAddress),
                rpc: trackedRpc,
            }),
            RPC_REQUEST_TIMEOUT_MS,
            'IDL resolution',
        );
        return error ? { error, hasFailedRead } : { fetched };
    } catch (rejected) {
        // every data outcome is an error-first Result, so a rejection is a timeout or a bug
        return { rejected };
    }
}

// A switch over our own spelling, not a pass-through: an upstream rename of IdlSource is then a compile
// error here instead of a silent change to the wire value.
function toSource(source: IdlSource): IdlSourceWire {
    switch (source) {
        case IdlSource.Pmp:
            return 'pmp';
        case IdlSource.Anchor:
            return 'anchor';
    }
}

function toFoundDiscovery(fetched: PublishedIdlClient): IdlDiscoveryResult {
    return {
        // Legacy (pre-0.30) IDLs convert to Codama at client creation and report as codama here.
        idl_type: getIdlStandard(fetched.client.idl),
        program_name: fetched.client.programName() ?? null,
        source: toSource(fetched.source),
        status: 'found',
        ...('authority' in fetched ? { authority: fetched.authority } : {}),
    };
}

function toErrorDiscovery(error: IdlError): IdlDiscoveryResult {
    switch (error.code) {
        case IDL_ERROR__IDL_NOT_FOUND:
            return { status: 'not_found' };
        case IDL_ERROR__IDL_FETCH_FAILED:
            return { reason: 'source_unavailable', status: 'unknown' };
        case IDL_ERROR__IDL_ADDRESS_MISMATCH:
            return { reason: 'address_unverified', status: 'unknown' };
        default:
            return { reason: 'idl_invalid', status: 'unknown' };
    }
}

/** `unavailable`: a read failed. `unreadable`: the published IDL is broken until its author repairs it. */
export type IdlFailure = 'unavailable' | 'unreadable';

/**
 * Resolver for the decode cascade — every failure resolves `null`, never rejects. `onFailure` runs when a later fetch
 * can give an IDL, so a caller can tell the failure from a program without an IDL.
 */
export function createIdlClientResolver(
    rpcEndpoints: Record<SupportedCluster, string>,
    logger: InspectorLogger,
    onFailure?: (failure: IdlFailure) => void,
): ResolveIdlClient {
    return async (programAddress, cluster) => {
        const outcome = await fetchOnChain(programAddress, createIdlRpc(cluster, rpcEndpoints));
        if ('fetched' in outcome) {
            return outcome.fetched.client;
        }
        if ('rejected' in outcome) {
            logger.warn(ns(`idl client resolution ${describeRejection(outcome.rejected)}`), {
                cluster,
                error: toSafeError(outcome.rejected),
                programAddress,
            });
            onFailure?.('unavailable');
            return null;
        }
        const failure = toIdlFailure(outcome);
        if (failure) onFailure?.(failure);
        // the cascade falls back to raw decoding either way, so only "no IDL published" is unremarkable
        if (outcome.error.code !== IDL_ERROR__IDL_NOT_FOUND) {
            logger.warn(ns('idl client resolution failed'), {
                cluster,
                error: toSafeError(outcome.error),
                programAddress,
            });
        }
        return null;
    };
}

function toIdlFailure({ error, hasFailedRead }: { error: IdlError; hasFailedRead: boolean }): IdlFailure | undefined {
    if (hasFailedRead) return 'unavailable';
    if (error.code === IDL_ERROR__IDL_PARSE_FAILED) return 'unreadable';
    return error.code === IDL_ERROR__IDL_FETCH_FAILED && !isUrlHosted(error) ? 'unreadable' : undefined;
}

function describeRejection(rejected: unknown): string {
    return rejected instanceof Error && rejected.name === 'TimeoutError' ? 'timed out' : 'rejected';
}

// The fetch never follows a URL in the metadata, so a later fetch of a url-hosted IDL fails too. `PmpUrlSourceError` of
// `@solana/idl` is matched by name because this package has no dependency on it.
function isUrlHosted({ cause }: IdlError): boolean {
    return cause instanceof Error && cause.name === 'PmpUrlSourceError';
}

/** Discovery for the program-IDL enrichment — the same fetch, mapped to the wire vocabulary. */
export function createProgramIdlDiscovery(
    rpcEndpoints: Record<SupportedCluster, string>,
    logger: InspectorLogger,
): DiscoverProgramIdl {
    return async (programAddress, cluster) => {
        const outcome = await fetchOnChain(programAddress, createIdlRpc(cluster, rpcEndpoints));
        if ('fetched' in outcome) {
            return { client: outcome.fetched.client, discovery: toFoundDiscovery(outcome.fetched) };
        }
        if ('rejected' in outcome) {
            logger.warn(ns(`program idl discovery ${describeRejection(outcome.rejected)}`), {
                cluster,
                error: toSafeError(outcome.rejected),
                programAddress,
            });
            return { client: null, discovery: { reason: 'source_unavailable', status: 'unknown' } };
        }
        return { client: null, discovery: toErrorDiscovery(outcome.error) };
    };
}
