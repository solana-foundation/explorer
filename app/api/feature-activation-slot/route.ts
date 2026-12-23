import { getRpc, resolveServerClusterUrl } from '@entities/cluster/server';
import { fetchFeatureActivationSlot, toActivationSlotPayload } from '@entities/feature-gate/server';
import { INCREASE_TX_V1_SIZE_LIMIT_FEATURE } from '@explorer/parsers/transaction';
import { isRetryableError, isRpcMisconfigError } from '@shared/lib/errors';
import { ERROR_CACHE_HEADERS, isTimeoutError, NO_STORE_HEADERS } from '@shared/lib/http-utils';
import { Logger } from '@shared/lib/logger';
import { UPSTREAM_TIMEOUT_MS } from '@shared/lib/timeouts';
import { type Address, address } from '@solana/kit';
import { NextResponse } from 'next/server';

// An activation is permanent once set, and a not-activated answer only changes when a gate activates at an
// epoch boundary. A few minutes of staleness costs a size limit nothing, and every visitor asks the same.
const ACTIVATION_SLOT_CACHE_HEADERS = {
    'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600',
};

// Only the gates Explorer reads, so a caller cannot cycle arbitrary addresses through the server's RPC to
// bust the shared cache. Add a key here when a new consumer reads its activation slot.
const SERVED_FEATURES = new Set<string>([INCREASE_TX_V1_SIZE_LIMIT_FEATURE]);

// Above the RPC bound this route passes to the node, so that bound is what fires and the classified
// branches answer, rather than the platform killing the invocation with no headers on the way out.
export const maxDuration = 35;

/** Known clusters only. A custom URL comes from the caller, so the server must never be aimed at it. */
export async function GET(request: Request) {
    const { search, searchParams } = new URL(request.url);
    const clusterParam = searchParams.get('cluster');
    const featureParam = searchParams.get('feature');

    // The CDN keys on the whole URL, so a second spelling of one request is a fresh miss. Comparing the
    // raw query against the params it parsed to leaves one URL that reaches the node: the one every
    // visitor's client already sends.
    if (
        clusterParam === null ||
        featureParam === null ||
        search !== `?cluster=${clusterParam}&feature=${featureParam}`
    ) {
        // Console only, like every refusal a caller can provoke: reporting one would hand anyone a way to
        // raise alerts.
        Logger.warn('[api:feature-activation-slot] Rejected a query that is not the canonical shape');
        return NextResponse.json({ error: 'Invalid query params' }, { headers: NO_STORE_HEADERS, status: 400 });
    }

    let feature: Address;
    try {
        feature = address(featureParam);
    } catch {
        Logger.warn('[api:feature-activation-slot] Rejected a feature that is not an address');
        return NextResponse.json({ error: 'Invalid feature address' }, { headers: NO_STORE_HEADERS, status: 400 });
    }

    if (!SERVED_FEATURES.has(featureParam)) {
        // Caller-provokable, so kept out of Sentry like the other refusals: an address Explorer never
        // reads should not reach the node, or the cache, at all.
        Logger.warn('[api:feature-activation-slot] Rejected a feature this route does not serve');
        return NextResponse.json({ error: 'Unsupported feature' }, { headers: NO_STORE_HEADERS, status: 400 });
    }

    const context = { cluster: clusterParam, feature: featureParam };
    const resolved = resolveServerClusterUrl(clusterParam);

    if (resolved.kind === 'refused') {
        Logger.warn('[api:feature-activation-slot] Refused a cluster the server must not resolve', context);
        return NextResponse.json({ error: 'Invalid cluster' }, { headers: NO_STORE_HEADERS, status: 400 });
    }

    if (resolved.kind === 'unconfigured') {
        // Ours, and no caller can provoke it: without an endpoint the gate cannot be read, so v1 and v2
        // transactions on this cluster show no size limit at all until someone sets one, and nothing else
        // would say so.
        Logger.error(new Error('[api:feature-activation-slot] No endpoint configured for cluster'), {
            sentry: true,
            sentryExtras: context,
        });
        return NextResponse.json({ error: 'Cluster not configured' }, { headers: ERROR_CACHE_HEADERS, status: 500 });
    }

    try {
        const slot = await fetchFeatureActivationSlot(getRpc(resolved.url), feature, {
            // A wedged node would otherwise hold the function open long past any useful answer.
            abortSignal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });

        return NextResponse.json(toActivationSlotPayload(slot), { headers: ACTIVATION_SLOT_CACHE_HEADERS });
    } catch (error) {
        if (isTimeoutError(error)) {
            Logger.warn('[api:feature-activation-slot] RPC request timed out', { sentry: true, sentryExtras: context });
            return NextResponse.json(
                { error: 'Upstream request timed out' },
                { headers: ERROR_CACHE_HEADERS, status: 504 },
            );
        }

        if (isRetryableError(error)) {
            Logger.warn('[api:feature-activation-slot] RPC error reading the feature account', {
                sentry: true,
                sentryExtras: { ...context, rpcError: error instanceof Error ? error.message : String(error) },
            });
            return NextResponse.json({ error: 'Upstream RPC error' }, { headers: ERROR_CACHE_HEADERS, status: 503 });
        }

        // 502 is what tells the client not to ask again: someone has to change configuration first.
        if (isRpcMisconfigError(error)) {
            Logger.error(error, { sentry: true, sentryExtras: { ...context, reason: 'rpc-refused' } });
            return NextResponse.json({ error: 'Upstream RPC error' }, { headers: ERROR_CACHE_HEADERS, status: 502 });
        }

        // The connection failures nothing above recognises land here, and they are worth another go. A
        // malformed account that fails to decode lands here too and would repeat, but a fixed-format feature
        // account decoding wrong is pathological, so the few wasted retries are cheaper than a branch for it.
        // 502 stays reserved for a node that refuses.
        Logger.error(new Error('[api:feature-activation-slot] Request failed', { cause: error }), {
            sentry: true,
            sentryExtras: {
                ...context,
                reason: 'unclassified',
                rpcError: error instanceof Error ? error.message : String(error),
            },
        });
        return NextResponse.json(
            { error: 'Failed to read the feature account' },
            { headers: ERROR_CACHE_HEADERS, status: 503 },
        );
    }
}
