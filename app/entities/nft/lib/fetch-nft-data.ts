import { getMetadataAddress, getMetadataCodec } from '@explorer/decoder-mpl-token-metadata';
import { type Address, fetchEncodedAccount, type GetAccountInfoApi, type Rpc } from '@solana/kit';
import { withBackoff } from '@utils/with-backoff';

import { RATE_LIMIT_BACKOFF_OPTIONS } from '@/app/shared/lib/rate-limit-backoff-options';

import getEditionInfo from './get-edition-info';
import { getMetadataJson, type GetMetadataJsonDeps } from './get-metadata-json';
import type { NFTData } from './types';

export type FetchNftDataDeps = GetMetadataJsonDeps;

export async function fetchNftData(
    rpc: Rpc<GetAccountInfoApi>,
    mint: Address,
    deps?: FetchNftDataDeps,
): Promise<NFTData | undefined> {
    try {
        const metadataAddress = await getMetadataAddress(mint);
        const account = await withBackoff(() => fetchEncodedAccount(rpc, metadataAddress), RATE_LIMIT_BACKOFF_OPTIONS);
        if (account.exists) {
            const metadata = getMetadataCodec().decode(account.data);
            const editionInfo = await getEditionInfo(rpc, metadata);
            const json = await getMetadataJson(metadata, deps);
            return { editionInfo, json, metadata };
        }
    } catch {}
    return undefined;
}
