import { fetchLatestIdls, fetchPmpIdl, parseIdl, PmpUrlSourceError } from '@solana/idl';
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
 * Both come from `fetchLatestIdls` — the package's own `GET /api/latest` resolver (PMP canonical →
 * fndn fallback, Anchor PDA, side by side). Native/builtin programs skip the Anchor leg (PMP only via
 * `fetchPmpIdl`): they can't have an Anchor IDL and some RPCs throw, instead of returning absent, for the
 * derived PDA (see NON_ANCHOR_PROGRAMS).
 *
 * Every `@solana/idl` fetcher surfaces absent/undecodable as a value and throws **only on RPC
 * failure**, so a blip propagates to the caller (retryable 502 / SWR retry) and is never cached as a
 * false-negative "no IDLs".
 *
 * PMP IDLs hosted at a URL are not fetched (see `IDL_OPTIONS`); an https URL is returned as
 * `programMetadataIdlUrl` so the UI can say where the IDL lives.
 */
export async function resolveProgramIdls(rpc: IdlRpc, programId: Address): Promise<ResolvedProgramIdls> {
    // Native/builtin programs can't have an Anchor IDL — skip the PDA lookup (see NON_ANCHOR_PROGRAMS);
    // some RPCs even throw for the derived PDA, so we must not attempt it.
    const resolveAnchor = !NON_ANCHOR_PROGRAMS.has(programId);

    let anchorContent: string | undefined;
    let pmpContent: string | undefined;
    // The IDL storage accounts the content was read from (derived PDAs / resolved PMP account).
    let anchorAccount: string | undefined;
    let pmpAccount: string | undefined;
    let pmpUrl: string | undefined;
    if (resolveAnchor) {
        // The package's side-by-side resolver (one round trip per source).
        const latest = await fetchLatestIdls(rpc, programId, IDL_OPTIONS);
        anchorContent = latest.anchor[0]?.content;
        pmpContent = latest.pmp[0]?.content;
        anchorAccount = latest.anchorAddress;
        pmpAccount = latest.pmpAddress;
        pmpUrl = latest.pmpUrl;
    } else {
        // Native program: PMP only (no Anchor PDA).
        const result = await fetchPmpIdl(rpc, programId, IDL_OPTIONS);
        if (result.status === 'ok') {
            pmpContent = result.content;
            pmpAccount = result.address;
        } else if (result.status === 'corrupt' && result.cause instanceof PmpUrlSourceError) {
            pmpUrl = result.cause.url;
        }
    }

    // No IDL-shape check: both sources parse only to a JSON object. PMP content may be Anchor-format or
    // Codama (whose `instructions` nest under `program`), so no single shape holds — format detection is
    // the client's job, and the Anchor tx-decoder (`useAnchorProgram`) guards itself.
    const anchorIdl = parseContent(anchorContent);
    const programMetadataIdl = parseContent(pmpContent);
    const programMetadataIdlUrl = programMetadataIdl ? undefined : toHttpsUrl(pmpUrl);
    return {
        anchorIdl,
        // Only surface a storage account for a source that resolved to a usable (parsed) IDL.
        anchorIdlAddress: anchorIdl ? anchorAccount : undefined,
        programMetadataIdl,
        programMetadataIdlAddress: programMetadataIdl ? pmpAccount : undefined,
        ...(programMetadataIdlUrl ? { programMetadataIdlUrl } : {}),
    };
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
function parseContent(content?: string): unknown {
    if (!content) return undefined;
    const result = parseIdl(content);
    return result.ok ? result.idl : undefined;
}
