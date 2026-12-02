import type { Address } from '@solana/kit';

/** Squads Vault Check API: https://docs.squads.so/main/development/api/vault-check */
const SQUADS_VAULT_CHECK_URL = 'https://4fnetmviidiqkjzenwxe66vgoa0soerr.lambda-url.us-east-1.on.aws/isSquadV2';

export const SQUADS_VAULT_CHECK_TIMEOUT_MS = 5_000;

export function getSquadsVaultCheckUrl(address: Address): string {
    return `${SQUADS_VAULT_CHECK_URL}/${address}`;
}
