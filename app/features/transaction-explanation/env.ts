import { isEnvEnabled } from '@utils/env';

import { DEFAULT_DEBUG, DEFAULT_MODEL, PROMPT_VERSION } from './config';

/**
 * Whether the feature is on. The card and the route both read the feature's state here only. BotID is part of it,
 * because the route refuses a request without a BotID challenge result.
 */
export function isExplanationEnabled(): boolean {
    return (
        isEnvEnabled(process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED) &&
        isEnvEnabled(process.env.NEXT_PUBLIC_BOTID_ENABLED)
    );
}

/** The model id. Server only: the browser cannot read the variable. */
export function getExplanationModel(): string {
    return process.env.TRANSACTION_EXPLANATION_MODEL || DEFAULT_MODEL;
}

/** Whether the report of a rejected answer holds the model input. Server only: the browser cannot read the variable. */
export function isExplanationDebug(): boolean {
    return isEnvEnabled(process.env.TRANSACTION_EXPLANATION_DEBUG || DEFAULT_DEBUG);
}

// A request without `v` asks for this version.
const FIRST_VERSION = '1';

/**
 * Returns the query string of a request: empty for the first version, else `?v=<version>`. The version holds
 * {@link PROMPT_VERSION}, then the cache version of the environment. The CDN caches by the full URL, so a change of
 * either leaves every cached answer behind.
 */
export function getExplanationQuery(): string {
    const version = getVersion();
    return version === FIRST_VERSION ? '' : toQuery(version);
}

/** Whether the route accepts a query string. Each accepted form has its own cache entry and model call, so no other form passes. */
export function isExplanationQuery(search: string): boolean {
    return search === getExplanationQuery() || search === toQuery(getVersion());
}

function getVersion(): string {
    const cacheVersion = process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION;
    return cacheVersion ? `${PROMPT_VERSION}-${cacheVersion}` : PROMPT_VERSION;
}

function toQuery(version: string): string {
    return `?${new URLSearchParams({ v: version })}`;
}
