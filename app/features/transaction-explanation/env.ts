import { isEnvEnabled } from '@utils/env';

const DEFAULT_MODEL = 'z-ai/glm-5.3-flash';

/**
 * Returns the model id while the feature is on, else `undefined`. The card and the route both read the feature's
 * state here only. BotID is part of it, because the route refuses a request without a BotID challenge result.
 */
export function getExplanationModel(): string | undefined {
    const isOn =
        isEnvEnabled(process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED) &&
        isEnvEnabled(process.env.NEXT_PUBLIC_BOTID_ENABLED);
    return isOn ? process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_MODEL || DEFAULT_MODEL : undefined;
}

/**
 * Returns the only query string the route accepts: `?v=<value>`, or an empty string while the variable is unset. The
 * CDN caches by the full URL, so another value leaves every cached answer behind.
 */
export function getExplanationQuery(): string {
    const v = process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION;
    return v ? `?${new URLSearchParams({ v })}` : '';
}
