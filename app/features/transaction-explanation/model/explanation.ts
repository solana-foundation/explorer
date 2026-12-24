import { AddressFromString } from '@explorer/parsers';
import { Cluster } from '@utils/cluster';
import { BigNumber } from 'bignumber.js';
import { array, enums, type Infer, integer, literal, nullable, object, refine, string, union } from 'superstruct';

/** The one cluster whose transactions the feature explains, and its name in the route path. */
export const EXPLANATION_CLUSTER = { id: Cluster.Mainnet, slug: 'mainnet-beta' } as const;

/**
 * Changes with every edit of the prompt, the model input, the parse, or `ExplanationResponseStruct`. The CDN and the
 * browser keep an answer for a year, so an old body that fails a changed struct fails on every retry.
 */
export const PROMPT_VERSION = '11';

export function getExplanationVersion(model: string): string {
    return `${PROMPT_VERSION}-${model}`;
}

export type Amount = { asset: 'sol'; amount: string } | { asset: 'token'; amount: string; mint: string };

export const SOL_UNIT = 'SOL';

export const KINDS = ['swap', 'transfer', 'stake', 'vote', 'mint', 'deploy', 'other'] as const;

// The card throws on an address or an amount that it cannot read, so a cached body with one must fail the struct.
const AddressStruct = refine(string(), 'address', value => AddressFromString.is(value));
const UiAmountStruct = refine(string(), 'amount', value => new BigNumber(value).isFinite());

const AmountStruct = union([
    object({ amount: UiAmountStruct, asset: literal('sol') }),
    object({ amount: UiAmountStruct, asset: literal('token'), mint: AddressStruct }),
]);

const SegmentStruct = union([
    object({ text: string(), type: literal('text') }),
    object({ address: AddressStruct, type: literal('address') }),
    object({ amount: AmountStruct, type: literal('amount') }),
]);
export type Segment = Infer<typeof SegmentStruct>;

const ExplanationStruct = object({
    failure: nullable(array(SegmentStruct)),

    headline: array(SegmentStruct),

    kind: enums(KINDS),
    note: nullable(array(SegmentStruct)),
    steps: array(object({ instructions: array(integer()), segments: array(SegmentStruct) })),
});
export type Explanation = Infer<typeof ExplanationStruct>;

export const ExplanationResponseStruct = union([
    object({ explanation: ExplanationStruct, status: literal('ok') }),
    object({ status: literal('rejected') }),
    object({ status: literal('too-large') }),
    object({ status: literal('paused') }),
]);
export type ExplanationResponse = Infer<typeof ExplanationResponseStruct>;
/** A spent limit ends without a new version, so a `paused` body is never cached. */
export type CacheableResponse = Exclude<ExplanationResponse, { status: 'paused' }>;
