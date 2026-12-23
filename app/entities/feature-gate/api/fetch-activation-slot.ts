import { type ConnectableUrl, getRpc } from '@entities/cluster/@x/feature-gate';
import { Logger } from '@shared/lib/logger';
import { ROUTE_TIMEOUT_MS, UPSTREAM_TIMEOUT_MS } from '@shared/lib/timeouts';
import type { Address } from '@solana/kit';
import type { Cluster } from '@utils/cluster';

import {
    type FeatureActivationSlot,
    fetchFeatureActivationSlot,
    parseActivationSlotPayload,
} from './fetch-feature-activation-slot';

/** Carries whether asking again could answer differently, judged where the response is in hand. */
export class ActivationSlotFetchError extends Error {
    override readonly name = 'ActivationSlotFetchError';
    readonly retryable: boolean;

    constructor(message: string, options: { retryable: boolean }) {
        super(message);
        this.retryable = options.retryable;
    }
}

/** An error from anywhere else is most likely the connection, which is worth another go. */
export function isRetryableActivationSlotError(error: unknown): boolean {
    return error instanceof ActivationSlotFetchError ? error.retryable : true;
}

/** The shared path for known clusters: one upstream read behind the CDN serves every visitor. */
export async function fetchActivationSlotFromRoute(cluster: Cluster, feature: Address): Promise<FeatureActivationSlot> {
    const response = await fetch(`/api/feature-activation-slot?cluster=${cluster}&feature=${feature}`, {
        // Without one, a connection that is accepted and never answered leaves the size limit absent for good.
        signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS),
    });

    if (!response.ok) {
        const retryable = RETRYABLE_STATUSES.has(response.status);
        // The one answer the route cannot have reported: it refuses a caller's input silently, since
        // anyone can provoke that. This client sends a single fixed request, so a refusal reaching it
        // means our own bug or a deploy that left it behind. Warned, not errored — the bot gate ahead of
        // the route refuses visitors it misjudges.
        if (response.status < 500 && !retryable) {
            Logger.warn('[feature-gate] /api/feature-activation-slot refused the request', {
                // `'always'`, not `true`: this runs in the browser, and only the client sees the route
                // refuse the one fixed request it sends. `true` would never leave the console here.
                sentry: 'always',
                sentryExtras: { cluster, feature, status: response.status },
            });
        }
        throw new ActivationSlotFetchError(`[feature-gate] /api/feature-activation-slot returned ${response.status}`, {
            retryable,
        });
    }

    // The route counts a 200 as answered, so nothing on its side reported this: an intermediary replied
    // in its place, or a deploy left the two sides disagreeing on the payload — and only the parse failure
    // tells those apart. Not retryable, because asking again cannot change a body's shape. Warned rather
    // than errored, like the refusal above: someone else's middlebox must not page us.
    try {
        return parseActivationSlotPayload(await response.json());
    } catch (error) {
        Logger.warn(UNREADABLE_BODY, {
            // `'always'`: the unreadable body is seen only here, in the browser, so `true` would report nothing.
            sentry: 'always',
            sentryExtras: { cluster, feature, parseError: error instanceof Error ? error.message : String(error) },
        });
        throw new ActivationSlotFetchError(UNREADABLE_BODY, { retryable: false });
    }
}

/** For endpoints the server cannot or must not reach — a custom URL, or a local validator. */
export function fetchActivationSlotFromRpc(url: ConnectableUrl, feature: Address): Promise<FeatureActivationSlot> {
    return fetchFeatureActivationSlot(getRpc(url), feature, { abortSignal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
}

// Asking again can only answer differently for these: the route's transient upstream error (503) and its
// deadline (504), plus a rate limit from anything standing in front of it (429). Its other answers wait on
// someone changing configuration — a 502 means the node refuses, so it is settled, not retried — and a rate
// limit is nobody's bug, so it is not reported either. The 503-transient / 502-settled split is this route's
// contract; a route that uses the opposite convention (e.g. /api/stake-rewards) needs its own set.
const RETRYABLE_STATUSES = new Set([429, 503, 504]);

// One sentence for the report and the throw: Sentry groups on the message, and a second wording would
// split one failure into two issues.
const UNREADABLE_BODY = '[feature-gate] /api/feature-activation-slot answered with a body it could not read';
