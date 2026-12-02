import { parseSquadsVaultCheckResponse } from '@explorer/decoder-squads/vault-check';
import { Logger } from '@shared/lib/logger';
import type { Address } from '@solana/kit';
import { Cluster } from '@utils/cluster';

import type { SquadsMultisigMapInfo } from '../model/types';

// SWR suspense treats `undefined` data as still loading, so "no multisig" has to be `null`.
// eslint-disable-next-line unicorn/no-null
const NO_MULTISIG = null;

// The route waits at most 5 s on Squads, so 10 s also covers a cold start and the CDN hop.
const SQUADS_VAULT_CHECK_TIMEOUT_BUDGET_MS = 10_000;

export async function fetchSquadsMultisigLookup(
    programAuthority: Address | undefined,
    cluster: Cluster,
): Promise<SquadsMultisigMapInfo | null> {
    if (cluster !== Cluster.Mainnet || !programAuthority) return NO_MULTISIG;
    try {
        const response = await fetch(`/api/squads-vault-check/${programAuthority}`, {
            signal: AbortSignal.timeout(SQUADS_VAULT_CHECK_TIMEOUT_BUDGET_MS),
        });
        if (!response.ok) {
            Logger.warn(`[squads-multisig] Vault check route returned ${response.status}`);
            return NO_MULTISIG;
        }
        const body = parseSquadsVaultCheckResponse(await response.json());
        return body && 'isSquad' in body && body.isSquad ? body : NO_MULTISIG;
    } catch (error) {
        Logger.warn('[squads-multisig] Vault check route request failed', { error });
        return NO_MULTISIG;
    }
}
