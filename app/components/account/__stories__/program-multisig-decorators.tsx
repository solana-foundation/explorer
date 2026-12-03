import type { SquadsVault } from '@explorer/decoder-squads/vault-check';
import { PublicKey } from '@solana/web3.js';
import type { Decorator } from '@storybook-config/types';
import { SWRConfig, unstable_serialize } from 'swr';

import { Cluster } from '@/app/utils/cluster';

/**
 * Seeds the vault check answer in the SWR cache, so the card renders it at once and the lookup makes no request.
 * The key is for mainnet, the cluster the stories run on.
 * Storybook cannot load the Squads IDL, so the approval threshold stays a skeleton.
 */
export function withVaultLookup(vault: SquadsVault | null): Decorator {
    return function WithVaultLookup(Story) {
        return (
            <SWRConfig
                value={{
                    fallback: {
                        [unstable_serialize(['squadsReverseMap', PublicKey.default.toString(), Cluster.Mainnet])]:
                            vault,
                    },
                }}
            >
                <Story />
            </SWRConfig>
        );
    };
}
