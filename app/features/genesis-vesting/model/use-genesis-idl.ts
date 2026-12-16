import { useProgramIdls } from '@entities/idl';
import { useCluster } from '@providers/cluster';
import type { RootNode } from 'codama';

import { GENESIS_PROGRAM_ADDRESS } from '../lib/program-id';

export type GenesisIdl =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'error'; retry: () => void }
    | { status: 'loaded'; idl: RootNode };

/**
 * The Codama IDL Genesis publishes through Program Metadata, which describes its accounts. Shares the cached
 * resolution the IDL instruction cards use, so a page that shows both fetches it once. A request that failed is
 * `error`, not `missing`: the IDL may well exist, and the view offers a retry.
 */
export function useGenesisIdl(): GenesisIdl {
    const { cluster, url } = useCluster();
    const { error, idls, retry } = useProgramIdls(GENESIS_PROGRAM_ADDRESS, url, cluster);
    if (idls === undefined) return { status: 'loading' };

    const codama = idls.find(({ standard }) => standard === 'Codama');
    if (codama?.standard === 'Codama') return { idl: codama.idl, status: 'loaded' };
    return error ? { retry, status: 'error' } : { status: 'missing' };
}
