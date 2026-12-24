import { Cluster, clusterSlug } from '@utils/cluster';
import { is } from 'superstruct';

import { BOT_RESPONSE } from '@/config/bot-response.mjs';

import { getExplanationQuery } from '../env';
import { type Explanation, ExplanationResponseStruct, getExplanationVersion } from '../model/explanation';

export type UnavailableReason = 'rejected' | 'too-large' | 'paused' | 'rate-limited' | 'refused' | 'outdated' | 'error';

export type ExplanationResult =
    { status: 'ready'; explanation: Explanation } | { status: 'unavailable'; reason: UnavailableReason };

export async function fetchExplanation(signature: string, model: string): Promise<ExplanationResult> {
    const version = encodeURIComponent(getExplanationVersion(model));
    const path = `/api/transaction-explanation/${version}/${clusterSlug(Cluster.Mainnet)}/${signature}`;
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
    if (!is(body, ExplanationResponseStruct)) return unavailable('error');
    return body.status === 'ok' ? { explanation: body.explanation, status: 'ready' } : unavailable(body.status);
}

function unavailable(reason: UnavailableReason): ExplanationResult {
    return { reason, status: 'unavailable' };
}
