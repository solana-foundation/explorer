import {
    type Address,
    type GetAccountInfoApi,
    getOptionDecoder,
    getU64Decoder,
    type Rpc,
    unwrapOption,
} from '@solana/kit';
import { FEATURE_PROGRAM_ID } from '@utils/parseFeatureAccount';

import { fromBase64 } from '@/app/shared/lib/bytes';

/** A feature account holds a bincode `Option<u64>`: a one-byte tag, then the activation slot. */
const featureAccountDecoder = getOptionDecoder(getU64Decoder());

/** The `activated_at` slot of a feature account. Null means the cluster has not activated the feature. */
export type FeatureActivationSlot = bigint | null;

/** The `activated_at` slot of the `feature` account, or null when the cluster has not activated it. */
export async function fetchFeatureActivationSlot(
    rpc: Rpc<GetAccountInfoApi>,
    feature: Address,
): Promise<FeatureActivationSlot> {
    const { value: account } = await rpc
        .getAccountInfo(feature, { commitment: 'confirmed', encoding: 'base64' })
        .send();
    // Anyone can fund the address before the gate is staged, which leaves a System-owned account with no data.
    // eslint-disable-next-line unicorn/no-null -- SWR reads undefined as "not loaded", so "not activated" is null
    if (account === null || account.owner !== FEATURE_PROGRAM_ID) return null;
    return unwrapOption(featureAccountDecoder.decode(fromBase64(account.data[0])));
}
