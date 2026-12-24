import { isSolanaError } from '@solana/kit';

export type LoggedError = { name: string; message: string; code?: number | string };

// A cause chain can hold a cycle.
const MAX_CAUSE_DEPTH = 5;

/**
 * Reduces a thrown value to a name, a message, and the first code along its `cause` chain. The rest of the chain is
 * dropped, because a transport error names the private RPC host there, and the console and Sentry both follow `cause`.
 *
 * @example Every logger call sanitises the error it carries
 * ```ts
 * logger.warn('idl client resolution failed', { error: toLoggedError(error), programAddress });
 * ```
 */
export function toLoggedError(error: unknown): LoggedError {
    if (!(error instanceof Error)) return { message: omitHosts(String(error)), name: 'NonError' };
    const code = findCode(error);
    return { message: omitHosts(error.message), name: error.name, ...(code === undefined ? {} : { code }) };
}

/** The call sites of an error, without its message, which can hold a host or a key. */
export function getStackFrames(error: unknown): string | undefined {
    if (!(error instanceof Error) || !error.stack) return undefined;
    const { message, stack } = error;
    // A message of several lines can hold a line that looks like a frame.
    const frames = stack.slice(stack.indexOf(message) + message.length).split('\n');
    return frames.filter(line => line.trimStart().startsWith('at ')).join('\n');
}

function findCode(error: Error): number | string | undefined {
    let current: unknown = error;
    for (let depth = 0; depth <= MAX_CAUSE_DEPTH && current instanceof Error; depth++) {
        const code = getOwnCode(current);
        if (code !== undefined) return code;
        current = current.cause;
    }
    return undefined;
}

function getOwnCode(error: Error): number | string | undefined {
    if (isSolanaError(error)) return error.context.__code;
    if (!('code' in error)) return undefined;
    return typeof error.code === 'number' || typeof error.code === 'string' ? error.code : undefined;
}

// A TLS or URL error writes the host into the message itself, and a host, a port, or a URL has a dot or a colon in a word.
function omitHosts(message: string): string {
    return message
        .split(' ')
        .map(word => (['.', ':'].some(mark => word.slice(0, -1).includes(mark)) ? '<omitted>' : word))
        .join(' ');
}
