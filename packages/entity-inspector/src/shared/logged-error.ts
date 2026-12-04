import { isSolanaError } from '@solana/kit';

import { asRecord } from './parse-helpers.js';

/**
 * An error reduced to what a log line needs. `code` is the SolanaError code, or else a numeric `code` property.
 * `causeCode` appears only when the `cause` is a SolanaError.
 */
export type LoggedError = {
    causeCode?: number;
    code?: number;
    message: string;
    name: string;
};

/**
 * Reduces any thrown value to its own `name`/`message`, dropping the `cause` chain.
 * Only the SolanaError code of the `cause` is kept, because a code carries no host.
 *
 * A transport `cause` carries the key-bearing RPC endpoint's host (`getaddrinfo ENOTFOUND <host>`),
 * and console logging walks the whole chain — so no log site may pass a raw upstream error.
 *
 * @example Every logger call sanitises the error it carries
 * ```ts
 * logger.warn(ns('idl client resolution failed'), { error: toLoggedError(error), programAddress });
 * ```
 */
export function toLoggedError(error: unknown): LoggedError {
    if (!(error instanceof Error)) {
        return { message: String(error), name: 'NonError' };
    }
    const code = getSolanaErrorCode(error) ?? asRecord(error)?.['code'];
    const causeCode = getSolanaErrorCode(error.cause);
    return {
        message: error.message,
        name: error.name,
        ...(typeof code === 'number' ? { code } : {}),
        ...(causeCode !== undefined ? { causeCode } : {}),
    };
}

function getSolanaErrorCode(value: unknown): number | undefined {
    if (!isSolanaError(value)) return undefined;
    const { __code: code } = value.context;
    return code;
}
