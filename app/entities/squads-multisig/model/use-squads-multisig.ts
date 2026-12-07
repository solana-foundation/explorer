import type { AccountClient, Program } from '@coral-xyz/anchor';
import { SQUADS_PROGRAM_ADDRESS } from '@explorer/decoder-squads/program-ids';
import type { SquadsVault, SquadsVersion } from '@explorer/decoder-squads/vault-check';
import { Logger } from '@shared/lib/logger';
import { getOwn } from '@shared/lib/object';
import type { Address } from '@solana/kit';
import { Cluster } from '@utils/cluster';
import { StructError, validate } from 'superstruct';
import useSWRImmutable from 'swr/immutable';

import { type MinimalMultisigInfo, SquadsV3MultisigAccount, SquadsV4MultisigAccount } from './types';

// SWR reports `undefined` while loading, so "no multisig" is `null`.
// eslint-disable-next-line unicorn/no-null
const NO_MULTISIG = null;

type AnchorAccountClient = Pick<AccountClient, 'coder' | 'getAccountInfo'>;

/**
 * Fetches a Squads multisig account over RPC and validates its threshold and members as a `MinimalMultisigInfo`.
 * Mainnet only.
 */
export function useSquadsMultisig({
    anchorProgram,
    cluster,
    vault,
}: {
    anchorProgram: Program | null | undefined;
    cluster: Cluster;
    vault: Pick<SquadsVault, 'multisig' | 'version'>;
}) {
    return useSWRImmutable<MinimalMultisigInfo | null>(
        // The account client comes from the Anchor program, so the request waits until the program loads.
        anchorProgram ? ['squadsMultisig', vault.multisig, vault.version, cluster] : undefined,
        async ([_prefix, multisig, version, cluster]: [string, Address, SquadsVersion, Cluster]) => {
            if (cluster !== Cluster.Mainnet) return NO_MULTISIG;
            const account = await fetchMultisigAccount({ anchorProgram, multisig, version });
            const multisigInfo = toMinimalMultisigInfo(version, account);
            if (multisigInfo instanceof StructError) {
                Logger.error(new Error('[squads-multisig] Multisig account does not match its Squads schema'), {
                    sentry: 'always',
                    sentryExtras: { multisig, validationError: multisigInfo.message, version },
                });
                return NO_MULTISIG;
            }
            return multisigInfo;
        },
    );
}

async function fetchMultisigAccount({
    anchorProgram,
    multisig,
    version,
}: {
    anchorProgram: Program | null | undefined;
    multisig: Address;
    version: SquadsVersion;
}): Promise<unknown> {
    const accountClients: Partial<Record<string, AnchorAccountClient>> = anchorProgram?.account ?? {};
    const accountName = version === 'v4' ? 'multisig' : 'ms';
    const accountClient = getOwn(accountClients, accountName);
    if (!accountClient) throw new Error(`Squads ${version} account client is not loaded`);
    const accountInfo = await accountClient.getAccountInfo(multisig, 'confirmed');
    if (!accountInfo) throw new Error(`Squads ${version} multisig account does not exist`);
    // The Squads API names the multisig address, and the Anchor coder checks only the discriminator.
    // Anchor takes `programId` from the IDL, so the owner is compared with the known Squads program.
    if (accountInfo.owner.toBase58() !== getOwn(SQUADS_PROGRAM_ADDRESS, version)) {
        throw new Error(`Squads ${version} multisig account is not owned by the Squads ${version} program`);
    }
    return accountClient.coder.accounts.decode(accountName, accountInfo.data);
}

function toMinimalMultisigInfo(version: SquadsVersion, account: unknown): MinimalMultisigInfo | StructError {
    if (version === 'v4') {
        const [error, multisig] = validate(account, SquadsV4MultisigAccount);
        return error ?? { multisig, version };
    }
    const [error, multisig] = validate(account, SquadsV3MultisigAccount);
    return error ?? { multisig, version };
}
