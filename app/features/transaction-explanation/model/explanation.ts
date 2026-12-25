import { AddressFromString } from '@explorer/parsers';
import { BigNumber } from 'bignumber.js';
import { array, enums, type Infer, integer, literal, nullable, object, refine, string, union } from 'superstruct';

import { PROMPT_VERSION } from '../config';

export function getExplanationVersion(model: string): string {
    return `${PROMPT_VERSION}-${model}`;
}

export type Amount = { asset: 'sol'; amount: string } | { asset: 'token'; amount: string; mint: string };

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

// `parseExplanation` limits the content before a body is cached, so this struct checks only what the card needs to render.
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
