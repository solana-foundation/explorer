import {
    getEditionCodec,
    getMasterEditionAddress,
    getMasterEditionCodec,
    Key,
    type Metadata,
} from '@explorer/decoder-mpl-token-metadata';
import { assertAccountExists, fetchEncodedAccount, type GetAccountInfoApi, type Rpc } from '@solana/kit';
import { withBackoff } from '@utils/with-backoff';

import { RATE_LIMIT_BACKOFF_OPTIONS } from '@/app/shared/lib/rate-limit-backoff-options';

import type { EditionInfo } from './types';

export default async function getEditionInfo(rpc: Rpc<GetAccountInfoApi>, metadata: Metadata): Promise<EditionInfo> {
    try {
        const editionAddress = await getMasterEditionAddress(metadata.mint);
        const editionAccount = await withBackoff(
            () => fetchEncodedAccount(rpc, editionAddress),
            RATE_LIMIT_BACKOFF_OPTIONS,
        );

        if (editionAccount.exists) {
            if (editionAccount.data[0] === Key.MasterEditionV1 || editionAccount.data[0] === Key.MasterEditionV2) {
                return {
                    edition: undefined,
                    masterEdition: getMasterEditionCodec().decode(editionAccount.data),
                };
            } else if (editionAccount.data[0] === Key.EditionV1) {
                const editionData = getEditionCodec().decode(editionAccount.data);
                const parentAccount = await withBackoff(
                    () => fetchEncodedAccount(rpc, editionData.parent),
                    RATE_LIMIT_BACKOFF_OPTIONS,
                );
                assertAccountExists(parentAccount);
                return {
                    edition: editionData,
                    masterEdition: getMasterEditionCodec().decode(parentAccount.data),
                };
            }
        }
    } catch {
        /* ignore */
    }

    return {
        edition: undefined,
        masterEdition: undefined,
    };
}
