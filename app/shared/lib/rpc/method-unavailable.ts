import { isJsonRpcPayload } from '@solana/kit';
import { is, optional, string, type, unknown } from 'superstruct';

import { isMethodNotFound } from '../rpc-errors';
import type { SolanaRpcTransport } from './providers';

const ErrorResponse = type({ error: type({ code: unknown(), message: optional(string()) }) });

/** The endpoint does not serve the method, so the same request fails until the endpoint changes. */
export class RpcMethodUnavailableError extends Error {
    constructor(method: string, options?: ErrorOptions) {
        super(`The endpoint does not serve ${method}`, options);
        this.name = 'RpcMethodUnavailableError';
    }
}

/** The answer in place of the data of an optional method that the endpoint does not serve. */
export type MethodUnavailable = { kind: 'unavailable' };

/** Turns {@link RpcMethodUnavailableError} into {@link MethodUnavailable}. Rejects with every other failure. */
export async function orUnavailable<T>(answer: Promise<T>): Promise<T | MethodUnavailable> {
    try {
        return await answer;
    } catch (error) {
        if (error instanceof RpcMethodUnavailableError) return { kind: 'unavailable' };
        throw error;
    }
}

/** Throws {@link RpcMethodUnavailableError} when the endpoint does not serve the method. Passes on every other answer. */
export function optionalMethod(send: SolanaRpcTransport): SolanaRpcTransport {
    return async <TResponse>(config: Parameters<SolanaRpcTransport>[0]): Promise<TResponse> => {
        const response = await send<TResponse>(config);
        if (isJsonRpcPayload(config.payload) && saysMethodNotFound(response)) {
            throw new RpcMethodUnavailableError(config.payload.method, { cause: response });
        }
        return response;
    };
}

function saysMethodNotFound(response: unknown): boolean {
    if (!is(response, ErrorResponse)) return false;
    // The transport parses integers of a Solana method as bigint.
    return isMethodNotFound({ code: Number(response.error.code), message: response.error.message });
}
