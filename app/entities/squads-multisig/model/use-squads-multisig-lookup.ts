import type { SquadsVault } from '@explorer/decoder-squads/vault-check';
import type { Address } from '@solana/kit';
import type { Cluster } from '@utils/cluster';
import useSWRImmutable from 'swr/immutable';

import { fetchSquadsMultisigLookup } from '../api/fetch-squads-multisig-lookup';

/** Finds the Squads multisig that owns a program's upgrade authority. Mainnet only. */
export function useSquadsMultisigLookup(programAuthority: Address | undefined, cluster: Cluster) {
    return useSWRImmutable<SquadsVault | null>(
        ['squadsReverseMap', programAuthority, cluster],
        ([_prefix, authority, cluster]: [string, Address | undefined, Cluster]) =>
            fetchSquadsMultisigLookup(authority, cluster),
        { suspense: true },
    );
}
