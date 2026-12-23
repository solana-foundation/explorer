import {
    type Address,
    type GetAccountInfoApi,
    getOptionDecoder,
    getU64Decoder,
    type Rpc,
    unwrapOption,
} from '@solana/kit';
import { FEATURE_PROGRAM_ID } from '@utils/parseFeatureAccount';
import { assert, nullable, refine, string, type } from 'superstruct';

import { fromBase64 } from '@/app/shared/lib/bytes';

/** A feature account holds a bincode `Option<u64>`: a one-byte tag, then the activation slot. */
const featureAccountDecoder = getOptionDecoder(getU64Decoder());

/** The `activated_at` slot of a feature account. Null means the cluster has not activated the feature. */
export type FeatureActivationSlot = bigint | null;

/** The route payload. A bigint cannot cross JSON, so the slot travels as a string; null stays "not activated". */
export type ActivationSlotPayload = { slot: string | null };

/** The `activated_at` slot of the `feature` account, or null when the cluster has not activated it. */
export async function fetchFeatureActivationSlot(
    rpc: Rpc<GetAccountInfoApi>,
    feature: Address,
    { abortSignal }: { abortSignal?: AbortSignal } = {},
): Promise<FeatureActivationSlot> {
    const { value: account } = await rpc
        .getAccountInfo(feature, { commitment: 'confirmed', encoding: 'base64' })
        .send(abortSignal ? { abortSignal } : {});
    // Anyone can fund the address before the gate is staged, which leaves a System-owned account with no data.
    // eslint-disable-next-line unicorn/no-null -- SWR reads undefined as "not loaded", so "not activated" is null
    if (account === null || account.owner !== FEATURE_PROGRAM_ID) return null;
    return unwrapOption(featureAccountDecoder.decode(fromBase64(account.data[0])));
}

/** The route body for `slot`: the activation slot as a string, or null when the cluster has not activated it. */
export function toActivationSlotPayload(slot: FeatureActivationSlot): ActivationSlotPayload {
    // `slot` is bigint | null, so the else branch hands back the null without naming the literal.
    return { slot: typeof slot === 'bigint' ? slot.toString() : slot };
}

// A slot is an unsigned integer. `BigInt('')` is `0n` and `BigInt(' 7 ')` is `7n`, so an empty or padded
// string would read as a real slot; only a non-empty run of ASCII digits passes.
const isUnsignedInt = (value: string) => value.length > 0 && [...value].every(char => char >= '0' && char <= '9');
const ActivationSlotPayloadStruct = type({ slot: nullable(refine(string(), 'unsignedInt', isUnsignedInt)) });

/** Throws rather than handing back a slot it cannot vouch for, which the size limit would then present as read. */
export function parseActivationSlotPayload(body: unknown): FeatureActivationSlot {
    assert(body, ActivationSlotPayloadStruct);
    const { slot } = body;
    // Returns the parsed `slot` itself when it is null, so the "not activated" literal is never named here.
    return slot === null ? slot : BigInt(slot);
}
