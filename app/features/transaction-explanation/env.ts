import { isEnvEnabled } from '@utils/env';

const DEFAULT_MODEL = 'z-ai/glm-5.3-flash';
const DEFAULT_API_URL = 'https://inference-api.nousresearch.com/v1';

/** The model id that answers with `buildStubAnswer` and calls no provider. */
export const STUB_MODEL = 'stub';

/**
 * Returns the model id while the feature is on, else `undefined`. The card and the route both read the feature's
 * state here only. BotID is part of it, because the route refuses a request without a BotID challenge result.
 */
export function getExplanationModel(): string | undefined {
    const isOn =
        isEnvEnabled(process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED) &&
        isEnvEnabled(process.env.NEXT_PUBLIC_BOTID_ENABLED);
    const model = process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_MODEL || DEFAULT_MODEL;
    // A production reader must never see sample text presented as an explanation.
    const isStubInProduction = model === STUB_MODEL && process.env.NEXT_PUBLIC_VERCEL_ENV === 'production';
    return isOn && !isStubInProduction ? model : undefined;
}

/**
 * Returns the only query string the route accepts: `?v=<value>`, or an empty string while the variable is unset. The
 * CDN caches by the full URL, so another value leaves every cached answer behind.
 */
export function getExplanationQuery(): string {
    const v = process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION;
    return v ? `?${new URLSearchParams({ v })}` : '';
}

/** The base URL of an OpenAI-compatible API that serves the model of `getExplanationModel`. */
export function getExplanationApiUrl(): string {
    return process.env.TRANSACTION_EXPLANATION_API_URL || DEFAULT_API_URL;
}
