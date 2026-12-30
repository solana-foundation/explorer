import {
    fetchAnchorIdl,
    fetchPmpIdl,
    type IdlResult,
    parseIdl,
    type PmpIdlResult,
    PmpUrlSourceError,
    type SolanaRpcClient,
} from '@solana/idl';
import type { Address, Rpc, SolanaRpcApi } from '@solana/kit';

import { NON_ANCHOR_PROGRAMS } from './config';
import type { ProgramIdlSources } from './types';

// `createSolanaRpc(url)` produces this; the @solana/idl helpers accept its narrower `SolanaRpcClient`.
type IdlRpc = Rpc<SolanaRpcApi>;

/**
 * Never follow a PMP IDL hosted at a URL. The URL is chosen by the program's owner, so fetching it
 * would let anyone make the Explorer server (or a visitor's browser) request an address of their
 * choosing. Such an IDL is reported through `programMetadataIdlUrl` instead.
 */
const IDL_OPTIONS = { followUrlSources: false } as const;

/** Longest externally hosted IDL URL passed on to the UI. */
const MAX_IDL_URL_LENGTH = 2048;

/**
 * Resolver output: both IDL sources as parsed-but-not-yet-standard-narrowed JSON (`unknown`), each with
 * its on-chain storage account. Consumers narrow to `SupportedIdl` downstream (`ProgramIdlPair`).
 */
export type ResolvedProgramIdls = ProgramIdlSources<unknown>;

/**
 * Resolve a program's Anchor + PMP `idl`-seed IDLs, backed by `@solana/idl`. Shared by the
 * `/api/idl-latest` route (server) and the custom/localhost client resolver, so known and custom
 * clusters resolve identically. Both sources are always resolved.
 *
 * PMP reads the canonical account, then the fndn fallback. Native/builtin programs skip the Anchor leg:
 * they can't have an Anchor IDL and some RPCs throw, instead of returning absent, for the derived PDA (see
 * NON_ANCHOR_PROGRAMS).
 *
 * An absent or undecodable IDL is a value, and any failed account read throws. So a blip propagates to the
 * caller (retryable 502 / SWR retry) and is never cached as a false-negative "no IDLs".
 *
 * PMP IDLs hosted at a URL are not fetched (see `IDL_OPTIONS`); an https URL is returned as
 * `programMetadataIdlUrl` so the UI can say where the IDL lives.
 */
export async function resolveProgramIdls(rpc: IdlRpc, programId: Address): Promise<ResolvedProgramIdls> {
    // Native/builtin programs can't have an Anchor IDL — skip the PDA lookup (see NON_ANCHOR_PROGRAMS);
    // some RPCs even throw for the derived PDA, so we must not attempt it.
    const resolveAnchor = !NON_ANCHOR_PROGRAMS.has(programId);

    const failedReads: unknown[] = [];
    const trackedRpc = trackFailedReads(rpc, failedReads);
    const [pmp, anchor] = await Promise.all([
        fetchPmpIdl(trackedRpc, programId, IDL_OPTIONS),
        resolveAnchor ? fetchAnchorIdl(trackedRpc, programId) : undefined,
    ]);
    // `fetchPmpIdl` returns a dropped or aborted read as corrupt content, which would read as "no IDL" here.
    if (failedReads.length > 0) throw failedReads[0];
    const pmpUrl = pmp.status === 'corrupt' && pmp.cause instanceof PmpUrlSourceError ? pmp.cause.url : undefined;

    // No IDL-shape check: both sources parse only to a JSON object. PMP content may be Anchor-format or
    // Codama (whose `instructions` nest under `program`), so no single shape holds — format detection is
    // the client's job, and the Anchor tx-decoder (`useAnchorProgram`) guards itself.
    const anchorIdl = parseContent(anchor);
    const programMetadataIdl = parseContent(pmp);
    const programMetadataIdlUrl = programMetadataIdl ? undefined : toHttpsUrl(pmpUrl);
    return {
        anchorIdl,
        // Only surface a storage account for a source that resolved to a usable (parsed) IDL.
        anchorIdlAddress: anchorIdl ? anchor?.address : undefined,
        programMetadataIdl,
        programMetadataIdlAddress: programMetadataIdl ? pmp.address : undefined,
        ...(programMetadataIdlUrl ? { programMetadataIdlUrl } : {}),
        ...(isUnreadable(anchor, anchorIdl) || (isUnreadable(pmp, programMetadataIdl) && pmpUrl === undefined)
            ? { hasUnreadableIdl: true }
            : {}),
    };
}

/** Records each failed account read, because a fetcher can return the failure as a value. */
function trackFailedReads(rpc: IdlRpc, failedReads: unknown[]): SolanaRpcClient {
    const tracked = {
        getAccountInfo: (...args: Parameters<IdlRpc['getAccountInfo']>) => ({
            send: async (options?: { abortSignal?: AbortSignal }) => {
                try {
                    return await rpc.getAccountInfo(...args).send(options);
                } catch (error) {
                    failedReads.push(error);
                    throw error;
                }
            },
        }),
    };
    // The IDL fetchers read accounts and nothing else
    return tracked as unknown as SolanaRpcClient;
}

function isUnreadable(result: IdlResult | PmpIdlResult | undefined, idl: unknown): boolean {
    return result !== undefined && result.status !== 'absent' && idl === undefined;
}

/** The URL if it is a well-formed https URL of reasonable length, otherwise `undefined`. */
function toHttpsUrl(url?: string): string | undefined {
    if (!url || url.length > MAX_IDL_URL_LENGTH) return undefined;
    try {
        return new URL(url).protocol === 'https:' ? url : undefined;
    } catch {
        return undefined;
    }
}

/** Parse fetched IDL content to a JSON object, or `undefined` (absent / not JSON / not an object). */
function parseContent(result: IdlResult | PmpIdlResult | undefined): unknown {
    if (result?.status !== 'ok') return undefined;
    const parsed = parseIdl(result.content);
    return parsed.ok ? parsed.idl : undefined;
}
