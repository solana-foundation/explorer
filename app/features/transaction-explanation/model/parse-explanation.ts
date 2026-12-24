import 'server-only';

import { type ModelTextRejection, parseModelText } from '@entities/untrusted-text/server';
import {
    array,
    enums,
    type Infer,
    integer,
    is,
    literal,
    nonempty,
    nullable,
    object,
    optional,
    string,
    union,
} from 'superstruct';

import { type Amount, type Explanation, KINDS, type Segment, SOL_UNIT } from './explanation';

export const MAX_STEPS = 6;
/** The most characters of text in one sentence field, such as the headline or a step. */
export const MAX_TEXT_LENGTH = 500;
const MAX_RAW_LENGTH = 1000;

const ModelSegmentStruct = union([
    object({ text: string(), type: literal('text') }),
    object({ index: integer(), type: literal('account') }),
    object({ index: integer(), type: literal('amount') }),
]);
type ModelSegment = Infer<typeof ModelSegmentStruct>;

const ModelExplanationStruct = object({
    failure: nullable(nonempty(array(ModelSegmentStruct))),

    headline: nonempty(array(ModelSegmentStruct)),

    kind: enums(KINDS),
    note: optional(nullable(array(ModelSegmentStruct))),
    steps: array(object({ instructions: array(integer()), segments: array(ModelSegmentStruct) })),
});

export type ParseContext = {
    accounts: string[];
    amounts: Amount[];
    instructionCount: number;
    labels: string[];
    failed: boolean;
    customErrorCode: number | undefined;
};

export type RejectCase =
    'struct' | 'index' | 'instruction' | 'address' | 'reference' | 'number' | 'failure' | 'steps' | ModelTextRejection;

export type ParsedExplanation =
    { status: 'ok'; explanation: Explanation } | { status: 'rejected'; rejectCase: RejectCase; raw: string };

export function parseExplanation(output: unknown, context: ParseContext): ParsedExplanation {
    const rejected = (rejectCase: RejectCase): ParsedExplanation => ({
        raw: (typeof output === 'string' ? output : (JSON.stringify(output) ?? '')).slice(0, MAX_RAW_LENGTH),
        rejectCase,
        status: 'rejected',
    });
    if (!is(output, ModelExplanationStruct) || isBlank(output.headline)) return rejected('struct');
    if ((output.failure !== null) !== context.failed) return rejected('failure');
    if (output.steps.length > MAX_STEPS) return rejected('steps');

    const instructionNumbers = output.steps.flatMap(step => step.instructions);
    if (instructionNumbers.some(number => number < 1 || number > context.instructionCount)) {
        return rejected('instruction');
    }

    const note = output.note && !isBlank(output.note) ? output.note : undefined;
    const sentences = [output.headline, output.failure ?? [], note ?? [], ...output.steps.map(step => step.segments)];
    if (sentences.flat().some(segment => !toSegment(segment, context))) return rejected('index');
    for (const sentence of sentences) {
        const rejectCase = findRejectCase(toTextRuns(sentence), context);
        if (rejectCase) return rejected(rejectCase);
    }

    const toSegments = (modelSegments: ModelSegment[]): Segment[] =>
        removeSolAfterSolAmounts(modelSegments.flatMap(segment => toSegment(segment, context) ?? []));
    return {
        explanation: {
            failure: output.failure && toSegments(output.failure),

            headline: toSegments(output.headline),

            kind: output.kind,
            // eslint-disable-next-line unicorn/no-null -- the response is JSON, which has no undefined
            note: note ? toSegments(note) : null,
            steps: output.steps.map(step => ({
                instructions: [...new Set(step.instructions)],
                segments: toSegments(step.segments),
            })),
        },
        status: 'ok',
    };
}

function toSegment(segment: ModelSegment, { accounts, amounts }: ParseContext): Segment | undefined {
    if (segment.type === 'text') return segment;
    if (segment.type === 'account') {
        const address = accounts[segment.index];
        return address === undefined ? undefined : { address, type: 'address' };
    }
    const amount = amounts[segment.index];
    return amount && { amount, type: 'amount' };
}

function removeSolAfterSolAmounts(segments: Segment[]): Segment[] {
    return segments.map((segment, index) => {
        const previous = segments[index - 1];
        if (segment.type !== 'text' || previous?.type !== 'amount' || previous.amount.asset !== 'sol') return segment;
        const text = segment.text.trimStart();
        const repeatsUnit = text.startsWith(SOL_UNIT) && !LETTER_OR_DIGIT.test(text.charAt(SOL_UNIT.length));
        return repeatsUnit ? { ...segment, text: text.slice(SOL_UNIT.length) } : segment;
    });
}

function isBlank(segments: ModelSegment[]): boolean {
    return segments.every(segment => segment.type === 'text' && segment.text.trim() === '');
}

function toTextRuns(segments: ModelSegment[]): string[] {
    const runs = [''];
    for (const segment of segments) {
        if (segment.type === 'text') runs[runs.length - 1] += segment.text;
        else runs.push('');
    }
    return runs;
}

// eslint-disable-next-line no-restricted-syntax -- an address is a base58 run of this length
const ADDRESS_LENGTH_BASE58_RUN = /[1-9A-HJ-NP-Za-km-z]{32,}/;
// eslint-disable-next-line no-restricted-syntax -- the shape of a reference in the model input
const REFERENCE = /@[am]\d+/;
// eslint-disable-next-line no-restricted-syntax -- digits of every script count, so a character class is needed
const AMOUNT_LIKE_NUMBER = /\p{Nd}{4,}|\p{Nd}[.,'_\s]\p{Nd}/u;
// eslint-disable-next-line no-restricted-syntax -- letters of every script count, so a character class is needed
const LETTER = /\p{L}/u;
// eslint-disable-next-line no-restricted-syntax -- letters and digits of every script count
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
// eslint-disable-next-line no-restricted-syntax -- digits of every script count
const DIGIT = /\p{N}/u;

function findRejectCase(runs: string[], context: ParseContext): RejectCase | undefined {
    if (runs.some(run => ADDRESS_LENGTH_BASE58_RUN.test(run))) return 'address';
    if (runs.some(run => REFERENCE.test(run))) return 'reference';
    // A space stands for each address and amount, so the text on its two sides forms no domain.
    const parsed = parseModelText({ allowedNames: context.labels, maxLength: MAX_TEXT_LENGTH }, runs.join(' '));
    if (parsed.status === 'rejected') return parsed.reason;
    return runs.some(run => AMOUNT_LIKE_NUMBER.test(removeAllowedNumbers(run, context))) ? 'number' : undefined;
}

function removeAllowedNumbers(text: string, { customErrorCode, labels }: ParseContext): string {
    const code = customErrorCode === undefined ? [] : [`0x${customErrorCode.toString(16)}`, String(customErrorCode)];
    const names = labels.flatMap(label => [label, ...label.split(' ')]).filter(name => LETTER.test(name));
    const allowed = [...names, ...code].sort((a, b) => b.length - a.length);
    return allowed.reduce(removeWholeWord, text);
}

function removeWholeWord(text: string, name: string): string {
    const lowerText = text.toLowerCase();
    const lowerName = name.toLowerCase();
    let result = '';
    let from = 0;
    for (let at = lowerText.indexOf(lowerName); at !== -1; at = lowerText.indexOf(lowerName, from)) {
        const end = at + name.length;
        const isPartOfWord =
            touchesWord(text.charAt(at - 1), text.charAt(at - 2)) ||
            touchesWord(text.charAt(end), text.charAt(end + 1));
        result += text.slice(from, at) + (isPartOfWord ? text.slice(at, end) : ' ');
        from = end;
    }
    return result + text.slice(from);
}

function touchesWord(next: string, afterNext: string): boolean {
    return LETTER_OR_DIGIT.test(next) || ((next === '.' || next === ',') && DIGIT.test(afterNext));
}
