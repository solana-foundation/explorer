import type { Program } from '@coral-xyz/anchor';
import type { SquadsVersion } from '@explorer/decoder-squads/vault-check';
import { getOwn } from '@shared/lib/object';
import type { Commitment } from '@solana/web3.js';
import { Cluster } from '@utils/cluster';
import { is } from 'superstruct';
import useSWRImmutable from 'swr/immutable';

import { type MinimalMultisigInfo, SquadsV3MultisigAccount, SquadsV4MultisigAccount } from './types';

// SWR reports `undefined` while loading, so "no multisig" is `null`.
// eslint-disable-next-line unicorn/no-null
const NO_MULTISIG = null;

type AnchorAccountClient = { fetch(address: string, commitment: Commitment): Promise<unknown> };

/** Parses the threshold and members of a Squads multisig account into a `MinimalMultisigInfo`. Mainnet only. */
export function useSquadsMultisig(
    anchorProgram: Program | null | undefined,
    multisig: string | undefined,
    cluster: Cluster,
    version: SquadsVersion | undefined,
) {
    return useSWRImmutable<MinimalMultisigInfo | null>(
        ['squadsMultisig', multisig, cluster],
        async ([_prefix, multisig, cluster]: [string, string | undefined, Cluster]) => {
            if (cluster !== Cluster.Mainnet || !multisig || !version) return NO_MULTISIG;
            const account = await fetchMultisigAccount(anchorProgram, version, multisig);
            if (version === 'v4') {
                return is(account, SquadsV4MultisigAccount) ? { multisig: account, version } : NO_MULTISIG;
            }
            return is(account, SquadsV3MultisigAccount) ? { multisig: account, version } : NO_MULTISIG;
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
