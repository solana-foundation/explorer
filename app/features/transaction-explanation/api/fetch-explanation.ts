import { toTransactionIndexKey } from '@explorer/parsers/transaction';
import { type Failure, validate } from 'superstruct';

import { Logger } from '@/app/shared/lib/logger';
import { BOT_RESPONSE } from '@/config/bot-response.mjs';

import { getExplanationQuery } from '../env';
import { type Explanation, ExplanationResponseStruct } from '../model/explanation';

export type UnavailableReason =
    'rejected' | 'too-large' | 'paused' | 'rate-limited' | 'refused' | 'outdated' | 'invalid-body' | 'error';

export type ExplanationResult =
    { status: 'ready'; explanation: Explanation } | { status: 'unavailable'; reason: UnavailableReason };

export async function fetchExplanation(signature: string): Promise<ExplanationResult> {
    // A version 2 transaction opens by a hex ID or by its base58 key. One form in the URL gives it one cache entry.
    const key = toTransactionIndexKey(signature);
    const query = getExplanationQuery();
    let response: Response;
    try {
        response = await fetch(`/api/transaction-explanation/${key}${query}`);
    } catch {
        return unavailable('error');
    }

    if (response.status === 429) {
        return unavailable(response.headers.get('x-vercel-mitigated') === 'challenge' ? 'refused' : 'rate-limited');
    }
    if (response.status === BOT_RESPONSE.status) return unavailable('refused');
    if (response.status === 410) return unavailable('outdated');
    if (response.status !== 200) return unavailable('error');

    let json: unknown;
    try {
        json = await response.json();
    } catch {
        return unavailable('error');
    }
    const [error, body] = validate(json, ExplanationResponseStruct);
    if (error) {
        // The browser can hold this body for a year, so each retry fails on it again. Sentry samples browser reports, so
        // the reason has its own name in GA4.
        Logger.warn('[transaction-explanation] Response body does not match the struct', {
            sentry: 'always',
            // The error of a union names no field, and its failures do.
            sentryExtras: { failures: error.failures().map(toFieldAndType), query, signature },
        });
        return unavailable('invalid-body');
    }
    return body.status === 'ok' ? { explanation: body.explanation, status: 'ready' } : unavailable(body.status);
}

function toFieldAndType({ path, type }: Failure): string {
    return `${path.join('.')}: ${type}`;
}

function unavailable(reason: UnavailableReason): ExplanationResult {
    return { reason, status: 'unavailable' };
}
