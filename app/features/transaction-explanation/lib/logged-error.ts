import { isSolanaError } from '@solana/kit';

type LoggedError = { name: string; message: string; code?: number | string };

/**
 * Reduces a thrown value to a name, a message, and a code. The `cause` is dropped except for its code, because a
 * transport error names the private RPC host there, and the console and Sentry both follow `cause`.
 */
export function toLoggedError(error: unknown): LoggedError {
    if (!(error instanceof Error)) return { message: omitHosts(String(error)), name: 'NonError' };
    const code = getCode(error) ?? getCode(error.cause);
    return { message: omitHosts(error.message), name: error.name, ...(code === undefined ? {} : { code }) };
}

function getCode(error: unknown): number | string | undefined {
    if (isSolanaError(error)) return error.context.__code;
    if (!(error instanceof Error) || !('code' in error)) return undefined;
    return typeof error.code === 'number' || typeof error.code === 'string' ? error.code : undefined;
}

// A TLS or URL error writes the host into the message itself, and a host, a port, or a URL has a dot or a colon in a word.
function omitHosts(message: string): string {
    return message
        .split(' ')
        .map(word => (['.', ':'].some(mark => word.slice(0, -1).includes(mark)) ? '<omitted>' : word))
        .join(' ');
}
