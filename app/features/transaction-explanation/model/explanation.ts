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

/** Changes with every edit of the prompt or of the parse, so the CDN serves no answer of an earlier version. */
export const PROMPT_VERSION = '4';

/** The model id, or `undefined` when the feature is off. */
export function getExplanationModel(): string | undefined {
    return process.env.NEXT_PUBLIC_TRANSACTION_EXPLANATION_MODEL || undefined;
}

/** The version in the route path: the prompt version and the model id, which together decide an answer. */
export function getExplanationVersion(model: string): string {
    return `${PROMPT_VERSION}-${model}`;
}

export type Amount = { asset: 'sol'; amount: string } | { asset: 'token'; amount: string; mint: string };

/** The unit the card shows after an amount of native SOL. */
export const SOL_UNIT = 'SOL';

const KINDS = ['swap', 'transfer', 'stake', 'vote', 'mint', 'deploy', 'other'] as const;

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
    // A model can leave the field out when it has nothing to add.
    note: optional(nullable(array(ModelSegmentStruct))),
    steps: array(object({ instructions: array(integer()), segments: array(ModelSegmentStruct) })),
});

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
    /** One sentence about the setup instructions, such as a nonce advance. `null` when there is none. */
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

/** What the server read from the transaction. `parseExplanation` checks the model output against it. */
export type ParseContext = {
    accounts: string[];
    amounts: Amount[];
    /** The count of top-level instructions. A step names an instruction by its number, from 1. */
    instructionCount: number;
    /** The names the model input holds. A digit inside a name is not an amount. */
    labels: string[];
    failed: boolean;
    /** The `Custom` code of the transaction error, which a failure sentence can cite. */
    customErrorCode: number | undefined;
};

export type RejectCase = 'struct' | 'index' | 'instruction' | 'address' | 'reference' | 'number' | 'failure';

export type ParsedExplanation =
    { status: 'ok'; explanation: Explanation } | { status: 'rejected'; rejectCase: RejectCase };

/** Replaces each index of the model output with the value the server read, or rejects the whole answer. */
export function parseExplanation(output: unknown, context: ParseContext): ParsedExplanation {
    if (!is(output, ModelExplanationStruct) || isBlank(output.headline)) return rejected('struct');
    if ((output.failure !== null) !== context.failed) return rejected('failure');

    const instructionNumbers = output.steps.flatMap(step => step.instructions);
    if (instructionNumbers.some(number => number < 1 || number > context.instructionCount)) {
        return rejected('instruction');
    }

    const note = output.note && !isBlank(output.note) ? output.note : undefined;
    const sentences = [output.headline, output.failure ?? [], note ?? [], ...output.steps.map(step => step.segments)];
    if (sentences.flat().some(segment => !toSegment(segment, context))) return rejected('index');
    for (const text of sentences.flatMap(toTextRuns)) {
        const rejectCase = findRejectCase(text, context);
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

function rejected(rejectCase: RejectCase): ParsedExplanation {
    return { rejectCase, status: 'rejected' };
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

// The card shows the unit after a SOL amount, so a "SOL" that the model writes there shows twice.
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

// The card shows adjacent text segments as one run of characters, so the rules read them as one text.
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
const REFERENCE = /@(?:[am]\d+|unknown)/;
// More than three digits in a row, or two digits around one separator. "2 of 3 signers" has neither.
// eslint-disable-next-line no-restricted-syntax -- digits of every script count, so a character class is needed
const AMOUNT_LIKE_NUMBER = /\p{Nd}{4,}|\p{Nd}[.,'_\s]\p{Nd}/u;
// eslint-disable-next-line no-restricted-syntax -- letters of every script count, so a character class is needed
const LETTER = /\p{L}/u;
// eslint-disable-next-line no-restricted-syntax -- letters and digits of every script count
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
// eslint-disable-next-line no-restricted-syntax -- digits of every script count
const DIGIT = /\p{N}/u;

function findRejectCase(text: string, context: ParseContext): RejectCase | undefined {
    if (ADDRESS_LENGTH_BASE58_RUN.test(text)) return 'address';
    if (REFERENCE.test(text)) return 'reference';
    return AMOUNT_LIKE_NUMBER.test(removeAllowedNumbers(text, context)) ? 'number' : undefined;
}

function removeAllowedNumbers(text: string, { customErrorCode, labels }: ParseContext): string {
    const code = customErrorCode === undefined ? [] : [`0x${customErrorCode.toString(16)}`, String(customErrorCode)];
    // A label with no letter is a number, not a name. The longest name goes first: with `Token` removed
    // before `Token2022`, the digits `2022` stay.
    const names = labels.filter(label => LETTER.test(label));
    const allowed = [...names, ...code].sort((a, b) => b.length - a.length);
    return allowed.reduce(removeWholeWord, text);
}

// Removes the name only where no letter or digit touches it, so the code `1` stays inside `1111.11`.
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
