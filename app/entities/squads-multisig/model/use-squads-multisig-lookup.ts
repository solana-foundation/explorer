import type { Address } from '@solana/kit';
import { Cluster } from '@utils/cluster';
import useSWRImmutable from 'swr/immutable';

import { fetchSquadsMultisigLookup } from '../api/fetch-squads-multisig-lookup';
import type { SquadsMultisigMapInfo } from './types';

/** Finds the Squads multisig that owns a program's upgrade authority. Mainnet only. */
export function useSquadsMultisigLookup(programAuthority: Address | undefined, cluster: Cluster) {
    return useSWRImmutable<SquadsMultisigMapInfo | null>(
        ['squadsReverseMap', programAuthority, cluster],
        ([_prefix, authority, cluster]: [string, Address | undefined, Cluster]) =>
            fetchSquadsMultisigLookup(authority, cluster),
        { suspense: true },
    );
}
