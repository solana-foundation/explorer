import { type SquadsVault, SquadsVaultCheckResponse } from '@explorer/decoder-squads/vault-check';
import { Logger } from '@shared/lib/logger';
import type { Address } from '@solana/kit';
import { Cluster } from '@utils/cluster';
import { is } from 'superstruct';

// SWR suspense treats `undefined` data as still loading, so "no multisig" has to be `null`.
// eslint-disable-next-line unicorn/no-null
const NO_MULTISIG = null;

// Above the route's `SQUADS_VAULT_CHECK_TIMEOUT_MS` on Squads, with room for a cold start and the CDN hop.
const SQUADS_VAULT_CHECK_TIMEOUT_BUDGET_MS = 10_000;

export async function fetchSquadsMultisigLookup(
    programAuthority: Address | undefined,
    cluster: Cluster,
): Promise<SquadsVault | null> {
    if (cluster !== Cluster.Mainnet || !programAuthority) return NO_MULTISIG;
    try {
        const response = await fetch(`/api/squads-vault-check/${programAuthority}`, {
            signal: AbortSignal.timeout(SQUADS_VAULT_CHECK_TIMEOUT_BUDGET_MS),
        });
        if (!response.ok) {
            Logger.warn(`[squads-multisig] Vault check route returned ${response.status}`, { programAuthority });
            return NO_MULTISIG;
        }
        const body: unknown = await response.json();
        if (!is(body, SquadsVaultCheckResponse)) {
            Logger.error(new Error('[squads-multisig] Vault check route answered an unexpected body'), {
                sentry: 'always',
                sentryExtras: { programAuthority },
            });
            return NO_MULTISIG;
        }
        return body.isSquad === true ? body : NO_MULTISIG;
    } catch (error) {
        Logger.warn('[squads-multisig] Vault check route request failed', { error, programAuthority });
        return NO_MULTISIG;
    }
}
