import type { Program } from '@coral-xyz/anchor';
import type { SquadsVersion } from '@explorer/decoder-squads/vault-check';
import { Logger } from '@shared/lib/logger';
import { getOwn } from '@shared/lib/object';
import type { Commitment } from '@solana/web3.js';
import { Cluster } from '@utils/cluster';
import { StructError, validate } from 'superstruct';
import useSWRImmutable from 'swr/immutable';

import { type MinimalMultisigInfo, SquadsV3MultisigAccount, SquadsV4MultisigAccount } from './types';

// SWR reports `undefined` while loading, so "no multisig" is `null`.
// eslint-disable-next-line unicorn/no-null
const NO_MULTISIG = null;

type AnchorAccountClient = { fetch(address: string, commitment: Commitment): Promise<unknown> };

/**
 * Fetches a Squads multisig account over RPC and validates its threshold and members as a `MinimalMultisigInfo`.
 * Mainnet only.
 */
export function useSquadsMultisig(
    anchorProgram: Program | null | undefined,
    multisig: string | undefined,
    cluster: Cluster,
    version: SquadsVersion | undefined,
) {
    return useSWRImmutable<MinimalMultisigInfo | null>(
        // The account client comes from the Anchor program, so the request waits until the program loads.
        anchorProgram ? ['squadsMultisig', multisig, cluster] : undefined,
        async ([_prefix, multisig, cluster]: [string, string | undefined, Cluster]) => {
            if (cluster !== Cluster.Mainnet || !multisig || !version) return NO_MULTISIG;
            const account = await fetchMultisigAccount(anchorProgram, version, multisig);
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

function fetchMultisigAccount(
    anchorProgram: Program | null | undefined,
    version: SquadsVersion,
    multisig: string,
): Promise<unknown> {
    const accountClients: Partial<Record<string, AnchorAccountClient>> = anchorProgram?.account ?? {};
    const accountClient = getOwn(accountClients, version === 'v4' ? 'multisig' : 'ms');
    if (!accountClient) throw new Error(`Squads ${version} account client is not loaded`);
    return accountClient.fetch(multisig, 'confirmed');
}

function toMinimalMultisigInfo(version: SquadsVersion, account: unknown): MinimalMultisigInfo | StructError {
    if (version === 'v4') {
        const [error, multisig] = validate(account, SquadsV4MultisigAccount);
        return error ?? { multisig, version };
    }
    const [error, multisig] = validate(account, SquadsV3MultisigAccount);
    return error ?? { multisig, version };
}
