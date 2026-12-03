import type { Address } from '@solana/kit';
import type { StructError } from 'superstruct';

import { parseSquadsVaultCheckResponse, type SquadsVault } from './vault-check.js';

/**
 * Squads Vault Check API: https://docs.squads.so/main/development/api/vault-check
 * Squads documents `/isSquad`, but Explorer deliberately calls the undocumented `/isSquadV2` for its `multisig` field.
 */
const SQUADS_VAULT_CHECK_URL = 'https://4fnetmviidiqkjzenwxe66vgoa0soerr.lambda-url.us-east-1.on.aws/isSquadV2';

export const SQUADS_VAULT_CHECK_TIMEOUT_MS = 5_000;

export type SquadsVaultCheckResult =
    | { kind: 'vault'; vault: SquadsVault }
    | { kind: 'not-vault' }
    | { kind: 'failed'; reason: 'upstream-status'; status: number }
    | { kind: 'failed'; reason: 'upstream-error' | 'unreachable'; error: unknown }
    | { kind: 'failed'; reason: 'timeout' | 'malformed-body' }
    | { kind: 'failed'; reason: 'invalid-response'; body: unknown; validationError: StructError };

export function getSquadsVaultCheckUrl(address: Address): string {
    return `${SQUADS_VAULT_CHECK_URL}/${address}`;
}

export async function fetchSquadsVaultCheck(vaultAddress: Address): Promise<SquadsVaultCheckResult> {
    let body: unknown;
    try {
        const response = await fetch(getSquadsVaultCheckUrl(vaultAddress), {
            signal: AbortSignal.timeout(SQUADS_VAULT_CHECK_TIMEOUT_MS),
        });
        if (!response.ok) {
            // Node's fetch keeps the connection until the body is read or cancelled.
            await response.body?.cancel();
            return { kind: 'failed', reason: 'upstream-status', status: response.status };
        }
        body = await response.json();
    } catch (error) {
        if (isTimeoutError(error)) return { kind: 'failed', reason: 'timeout' };
        if (error instanceof SyntaxError) return { kind: 'failed', reason: 'malformed-body' };
        return { error, kind: 'failed', reason: 'unreachable' };
    }
    return toVaultCheckResult(body);
}

function toVaultCheckResult(body: unknown): SquadsVaultCheckResult {
    const response = parseSquadsVaultCheckResponse(body);
    if ('validationError' in response) {
        return { body, kind: 'failed', reason: 'invalid-response', validationError: response.validationError };
    }
    if ('error' in response) return { error: response.error, kind: 'failed', reason: 'upstream-error' };
    return response.isSquad ? { kind: 'vault', vault: response } : { kind: 'not-vault' };
}

function isTimeoutError(error: unknown): boolean {
    return error instanceof DOMException && error.name === 'TimeoutError';
}
