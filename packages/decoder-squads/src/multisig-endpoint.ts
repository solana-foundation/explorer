import type { Address } from '@solana/kit';
import { type StructError, type, validate } from 'superstruct';

import { SquadsAddress, type SquadsVault, SquadsVersion } from './vault-check.js';

const SQUADS_MULTISIG_URL = 'https://partner.multisig-api.squads.xyz/multisig';

export const SQUADS_VAULT_CHECK_TIMEOUT_MS = 5_000;

// Minimal response structure required for identifying a Squads multisig.
// Squads answers a vault or a multisig address with the multisig. The v3 and v4 bodies share only these fields.
// Squads publishes no docs. Bodies measured on 2026-12-07, with samples in `__tests__/vault-check-fixtures.ts`:
// v4:
// {
//     address: string,
//     defaultVault: string,
//     metadata: { version: 'v4' },
//     account: {
//         threshold: number,
//         timeLock: number,
//         total_signers: number,
//         members: { key: string, permissions: { mask: number } }[],
//         createKey: string,
//         configAuthority: string,
//         rentCollector: string | null,
//         bump: number,
//         transactionIndex: number,
//         staleTransactionIndex: number,
//     },
// }
// v3:
// {
//     address: string,
//     metadata: { version: 'v3' },
//     keys: string[],
//     threshold: number,
//     authority_index: number,
//     allow_external_execute: boolean,
//     bump: number,
//     create_key: string,
//     ms_change_index: number,
//     transaction_index: number,
// }
// 400:
// { status: 400, message: string }
const SquadsMultisigResponse = type({
    address: SquadsAddress,
    metadata: type({ version: SquadsVersion }),
});

export type SquadsVaultCheckResult =
    | { kind: 'vault'; vault: SquadsVault }
    | { kind: 'not-vault' }
    | { kind: 'failed'; reason: 'upstream-status'; status: number }
    | { kind: 'failed'; reason: 'unreachable'; error: unknown }
    | { kind: 'failed'; reason: 'timeout' | 'malformed-body' }
    | { kind: 'failed'; reason: 'invalid-response'; body: unknown; validationError: StructError };

export function getSquadsMultisigUrl(address: Address): string {
    return `${SQUADS_MULTISIG_URL}/${address}`;
}

export async function fetchSquadsVaultCheck(address: Address): Promise<SquadsVaultCheckResult> {
    try {
        const response = await fetch(getSquadsMultisigUrl(address), {
            signal: AbortSignal.timeout(SQUADS_VAULT_CHECK_TIMEOUT_MS),
        });
        if (response.ok) return toVaultCheckResult(address, await response.json());
        // Node's fetch keeps the connection until the body is read or cancelled.
        await response.body?.cancel();
        // For a valid address, Squads answers 400 when it finds no vault or multisig.
        // A v3 vault can also get 400 (seen for authority index 2), so it shows as "not a vault".
        if (response.status === 400) return { kind: 'not-vault' };
        return { kind: 'failed', reason: 'upstream-status', status: response.status };
    } catch (error) {
        if (isTimeoutError(error)) return { kind: 'failed', reason: 'timeout' };
        if (error instanceof SyntaxError) return { kind: 'failed', reason: 'malformed-body' };
        return { error, kind: 'failed', reason: 'unreachable' };
    }
}

function toVaultCheckResult(address: Address, body: unknown): SquadsVaultCheckResult {
    const [validationError, multisig] = validate(body, SquadsMultisigResponse);
    if (validationError) return { body, kind: 'failed', reason: 'invalid-response', validationError };
    // Squads also finds a multisig by its own address, and a multisig account is not a vault.
    if (multisig.address === address) return { kind: 'not-vault' };
    return { kind: 'vault', vault: { isSquad: true, multisig: multisig.address, version: multisig.metadata.version } };
}

function isTimeoutError(error: unknown): boolean {
    return error instanceof DOMException && error.name === 'TimeoutError';
}
