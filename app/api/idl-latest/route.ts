import { serverClusterUrlFromParam } from '@entities/cluster/server';
import { resolveProgramIdls } from '@entities/idl/server';
import { isRetryableError } from '@shared/lib/errors';
import { type Address, address, createSolanaRpc } from '@solana/kit';
import { NextResponse } from 'next/server';

import { Logger } from '@/app/shared/lib/logger';

const CACHE_DURATION = 30 * 60; // 30 minutes

const CACHE_HEADERS = {
    'Cache-Control': `public, max-age=${CACHE_DURATION}, s-maxage=${CACHE_DURATION}, stale-while-revalidate=60`,
};

// Resolve IDLs with a few retries. The RPC itself is reliable, but resolving a large IDL through the
// server runtime occasionally premature-closes the response body; a fresh client per attempt clears it.
// That is why this constructs its own client rather than taking the shared one from `getRpc` — reusing
// the cached client would retry through the transport that just failed.
async function resolveProgramIdlsWithRetry(
    url: string,
    programId: Address,
    attempts = 3,
): Promise<Awaited<ReturnType<typeof resolveProgramIdls>>> {
    let lastError: unknown;
    for (let attempt = 0; attempt < attempts; attempt++) {
        try {
            return await resolveProgramIdls(createSolanaRpc(url), programId);
        } catch (error) {
            lastError = error;
            if (attempt < attempts - 1 && isRetryableError(error)) {
                continue;
            }
            throw error;
        }
    }
    throw lastError;
}

/**
 * The single IDL-resolution endpoint for known clusters. Resolution lives in `resolveProgramIdls`
 * (shared with the custom/localhost client path); this route is the server transport edge: query
 * parsing, CDN cache headers, and the error-to-HTTP policy. It always resolves the Anchor IDL (unless
 * the program is native) and the PMP `idl` IDL — consumers read the field they need (`idls.anchor` /
 * `idls.programMetadata`).
 *
 * Error policy: `resolveProgramIdls` throws only on RPC failure — transient blips → retryable,
 * *uncached* 502 (no page); persistent misconfiguration → Sentry page. We never cache a
 * false-negative "no IDLs".
 */
export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const clusterProp = searchParams.get('cluster');
    const programAddress = searchParams.get('programAddress');

    if (!programAddress || !clusterProp) {
        return NextResponse.json({ error: 'Invalid query params' }, { status: 400 });
    }

    const url = serverClusterUrlFromParam(clusterProp);
    if (!url) {
        return NextResponse.json({ error: 'Invalid cluster' }, { status: 400 });
    }

    let programId: Address;
    try {
        programId = address(programAddress);
    } catch {
        return NextResponse.json({ error: 'Invalid program address' }, { status: 400 });
    }

    const context = { cluster: clusterProp, programAddress };

    try {
        const { anchorIdl, anchorIdlAddress, programMetadataIdl, programMetadataIdlAddress, programMetadataIdlUrl } =
            await resolveProgramIdlsWithRetry(url, programId);

        const idls = {
            anchor: anchorIdl,
            anchorAddress: anchorIdlAddress,
            programMetadata: programMetadataIdl,
            programMetadataAddress: programMetadataIdlAddress,
            programMetadataUrl: programMetadataIdlUrl,
        };
        return NextResponse.json({ idls }, { headers: CACHE_HEADERS, status: 200 });
    } catch (error) {
        // `resolveProgramIdls` surfaces absent/undecodable as values and throws only on RPC failure.
        // Transient blips → retryable 502 (uncached) without paging; misconfiguration → Sentry page.
        if (isRetryableError(error)) {
            Logger.warn('[api:idl-latest] RPC error resolving program IDLs', {
                ...context,
                rpcError: error instanceof Error ? error.message : String(error),
            });
            return NextResponse.json({ error: 'Upstream RPC error' }, { status: 502 });
        }
        Logger.panic(new Error('[api:idl-latest] Failed to resolve program IDLs', { cause: error }), {
            sentryExtras: context,
        });
        return NextResponse.json({ error: 'Failed to resolve IDLs' }, { status: 502 });
    }
}
