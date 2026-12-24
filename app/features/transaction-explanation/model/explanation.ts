import { Cluster } from '@utils/cluster';
import { array, enums, type Infer, integer, literal, nullable, object, string, union } from 'superstruct';

/** The one cluster whose transactions the feature explains, and its name in the route path. */
export const EXPLANATION_CLUSTER = { id: Cluster.Mainnet, slug: 'mainnet-beta' } as const;

/**
 * Changes with every edit of the prompt, the model input, the parse, or `ExplanationResponseStruct`. The CDN and the
 * browser keep an answer for a year, so an old body that fails a changed struct fails on every retry.
 */
export const PROMPT_VERSION = '10';

export function getExplanationVersion(model: string): string {
    return `${PROMPT_VERSION}-${model}`;
}

export type Amount = { asset: 'sol'; amount: string } | { asset: 'token'; amount: string; mint: string };

export const SOL_UNIT = 'SOL';

export const KINDS = ['swap', 'transfer', 'stake', 'vote', 'mint', 'deploy', 'other'] as const;

const AmountStruct = union([
    object({ amount: string(), asset: literal('sol') }),
    object({ amount: string(), asset: literal('token'), mint: string() }),
]);

const SegmentStruct = union([
    object({ text: string(), type: literal('text') }),
    object({ address: string(), type: literal('address') }),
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
