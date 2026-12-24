import { array, enums, type Infer, integer, literal, nullable, object, string, union } from 'superstruct';

/** Changes with every edit of the prompt or of the parse, so the CDN serves no answer of an earlier version. */
export const PROMPT_VERSION = '9';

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
