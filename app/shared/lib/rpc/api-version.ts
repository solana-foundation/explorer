import { isJsonRpcPayload } from '@solana/kit';
import { is, string, type, unknown } from 'superstruct';

import { addBreadcrumb } from '../sentry';
import type { RpcTarget } from './get-rpc';
import type { SolanaRpcTransport } from './providers';

const VersionedResponse = type({ result: type({ context: type({ apiVersion: string() }) }) });
const ErrorResponse = type({ error: type({ code: unknown() }) });

/**
 * Leaves a Sentry breadcrumb for each answer, with the `apiVersion` that gave it.
 * Breadcrumbs keep every call in order, so two versions behind one URL or one method stay apart.
 */
export function withApiVersionBreadcrumbs({ provider, url }: RpcTarget, send: SolanaRpcTransport): SolanaRpcTransport {
    const endpoint = endpointLabel(url);
    return async <TResponse>(config: Parameters<SolanaRpcTransport>[0]): Promise<TResponse> => {
        const leave = (level: 'info' | 'error', apiVersion = 'not provided') => {
            if (!isJsonRpcPayload(config.payload)) return;
            const { method } = config.payload;
            addBreadcrumb({ category: 'rpc', data: { apiVersion, endpoint, provider }, level, message: method });
        };
        try {
            const response = await send<TResponse>(config);
            const version = is(response, VersionedResponse) ? response.result.context.apiVersion : undefined;
            leave(is(response, ErrorResponse) ? 'error' : 'info', version);
            return response;
        } catch (error) {
            leave('error');
            throw error;
        }
    };
}

// Any other URL can belong to a visitor or carry a key, so its host stays out of the breadcrumb.
function endpointLabel(url: string): string {
    const host = URL.canParse(url) ? new URL(url).hostname : '';
    return host.endsWith('.solana.com') ? host : 'other';
}
