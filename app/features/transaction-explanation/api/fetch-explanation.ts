import { toTransactionIndexKey } from '@explorer/parsers/transaction';
import { is } from 'superstruct';

import { Logger } from '@/app/shared/lib/logger';
import { BOT_RESPONSE } from '@/config/bot-response.mjs';

import { EXPLANATION_CLUSTER } from '../config';
import { getExplanationQuery } from '../env';
import { type Explanation, ExplanationResponseStruct, getExplanationVersion } from '../model/explanation';
import { getReviewSample } from '../model/review-samples';

export type UnavailableReason = 'rejected' | 'too-large' | 'paused' | 'rate-limited' | 'refused' | 'outdated' | 'error';

export type ExplanationResult =
    { status: 'ready'; explanation: Explanation } | { status: 'unavailable'; reason: UnavailableReason };

export async function fetchExplanation(signature: string, model: string): Promise<ExplanationResult> {
    // REVIEW(HOO-1701): remove with `review-samples.ts` before the merge.
    const sample = getReviewSample(signature);
    if (sample) return { explanation: sample, status: 'ready' };

    const version = encodeURIComponent(getExplanationVersion(model));
    // A version 2 transaction opens by a hex ID or by its base58 key. One form in the URL gives it one cache entry.
    const key = toTransactionIndexKey(signature);
    const path = `/api/transaction-explanation/${version}/${EXPLANATION_CLUSTER.slug}/${key}`;
    let response: Response;
    try {
        response = await fetch(`${path}${getExplanationQuery()}`);
    } catch {
        return unavailable('error');
    }

    if (response.status === 429) {
        return unavailable(response.headers.get('x-vercel-mitigated') === 'challenge' ? 'refused' : 'rate-limited');
    }
    if (response.status === BOT_RESPONSE.status) return unavailable('refused');
    if (response.status === 410) return unavailable('outdated');
    if (response.status !== 200) return unavailable('error');

    const body: unknown = await response.json().catch(() => undefined);
    if (!is(body, ExplanationResponseStruct)) {
        // The browser can hold this body for a year, so each retry fails on it again.
        Logger.warn('[transaction-explanation] Response body does not match the struct', {
            sentry: 'always',
            sentryExtras: { signature, version: getExplanationVersion(model) },
        });
        return unavailable('error');
    }
    return body.status === 'ok' ? { explanation: body.explanation, status: 'ready' } : unavailable(body.status);
}

function unavailable(reason: UnavailableReason): ExplanationResult {
    return { reason, status: 'unavailable' };
}
