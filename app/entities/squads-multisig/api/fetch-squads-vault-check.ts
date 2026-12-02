import {
    parseSquadsVaultCheckResponse,
    type SquadsVaultCheckErrorResponse,
    type SquadsVaultCheckResponse,
    type SquadsVersion,
} from '@explorer/decoder-squads/vault-check';
import { getSquadsVaultCheckUrl, SQUADS_VAULT_CHECK_TIMEOUT_MS } from '@explorer/decoder-squads/vault-check-endpoint';
import { fetchUpstream, isTimeoutError } from '@shared/lib/http-utils';
import type { Address } from '@solana/kit';

export type SquadsVaultCheckResult =
    | { kind: 'vault'; version: SquadsVersion; multisig: Address }
    | { kind: 'not-vault' }
    | { kind: 'failed'; reason: 'upstream-status'; status: number }
    | { kind: 'failed'; reason: 'upstream-error' | 'unreachable'; error: unknown }
    | { kind: 'failed'; reason: 'timeout' | 'malformed-body' }
    | { kind: 'invalid-response' };

export async function fetchSquadsVaultCheck(vaultAddress: Address): Promise<SquadsVaultCheckResult> {
    try {
        const response = await fetchUpstream(getSquadsVaultCheckUrl(vaultAddress), {
            signal: AbortSignal.timeout(SQUADS_VAULT_CHECK_TIMEOUT_MS),
        });
        if (!response.ok) return { kind: 'failed', reason: 'upstream-status', status: response.status };
        return toVaultCheckResult(parseSquadsVaultCheckResponse(await response.json()));
    } catch (error) {
        if (isTimeoutError(error)) return { kind: 'failed', reason: 'timeout' };
        if (error instanceof SyntaxError) return { kind: 'failed', reason: 'malformed-body' };
        return { error, kind: 'failed', reason: 'unreachable' };
    }
}

function toVaultCheckResult(
    response: SquadsVaultCheckResponse | SquadsVaultCheckErrorResponse | undefined,
): SquadsVaultCheckResult {
    if (!response) return { kind: 'invalid-response' };
    if ('error' in response) return { error: response.error, kind: 'failed', reason: 'upstream-error' };
    if (!response.isSquad) return { kind: 'not-vault' };
    return { kind: 'vault', multisig: response.multisig, version: response.version };
}
