import 'server-only';

import { type ModelTextRejection, normalizeText, parseModelText } from '@entities/untrusted-text/server';
import { AddressFromString } from '@explorer/parsers';
import { validate } from 'superstruct';

import { SOL_SYMBOL } from '@/app/shared/lib/sol-symbol';

import { MAX_STEPS, MAX_TEXT_LENGTH, ModelExplanationStruct, type ModelSegment } from './answer-contract';
import type { Amount, Explanation, Segment } from './explanation';

const MAX_RAW_LENGTH = 1000;
const MAX_DETAIL_LENGTH = 200;

/** A name that the answer may hold. The author of a program chooses its names, so such a name can state an amount. */
export type Label = { text: string; source: 'explorer' | 'token-list' | 'program' };

export type ParseContext = {
    accounts: string[];
    amounts: Amount[];
    instructionCount: number;
    labels: Label[];
    failed: boolean;
    customErrorCode: number | undefined;
};

export type RejectCase =
    'struct' | 'index' | 'instruction' | 'address' | 'reference' | 'number' | 'failure' | 'steps' | ModelTextRejection;

/** `path` names the field of the answer, and `detail` holds the text or the value that a rule rejected. */
type Rejection = { rejectCase: RejectCase; path: string; detail: string };

export type ParsedExplanation =
    { status: 'ok'; explanation: Explanation } | ({ status: 'rejected'; raw: string } & Rejection);

export function parseExplanation(output: unknown, context: ParseContext): ParsedExplanation {
    const rejected = ({ detail, path, rejectCase }: Rejection): ParsedExplanation => ({
        detail: detail.slice(0, MAX_DETAIL_LENGTH),
        path,
        raw: (typeof output === 'string' ? output : (JSON.stringify(output) ?? '')).slice(0, MAX_RAW_LENGTH),
        rejectCase,
        status: 'rejected',
    });
    const [error, answer] = validate(output, ModelExplanationStruct);
    if (error) {
        // The message writes an object as `[object Object]`. The value comes first, so the length limit cuts the message.
        const detail = `${JSON.stringify(error.value)} -- ${error.message}`;
        return rejected({ detail, path: error.path.join('.'), rejectCase: 'struct' });
    }
    if ((answer.failure !== null) !== context.failed) {
        return rejected({ detail: `failed: ${context.failed}`, path: 'failure', rejectCase: 'failure' });
    }
    if (answer.steps.length > MAX_STEPS) {
        return rejected({ detail: String(answer.steps.length), path: 'steps', rejectCase: 'steps' });
    }
    for (const [index, { instructions }] of answer.steps.entries()) {
        const unknown = instructions.find(number => number < 1 || number > context.instructionCount);
        if (unknown === undefined) continue;
        return rejected({
            detail: String(unknown),
            path: `steps.${index}.instructions`,
            rejectCase: 'instruction',
        });
    }

    const headline = parseSentence(context, 'headline', answer.headline.segments);
    const failure = parseSentence(context, 'failure', answer.failure?.segments ?? []);
    const note = parseSentence(context, 'note', answer.note?.segments ?? []);
    const steps = answer.steps.map(({ instructions, segments }, index) => ({
        ...parseSentence(context, `steps.${index}.segments`, segments),
        instructions: [...new Set(instructions)],
    }));
    for (const sentence of [headline, failure, note, ...steps]) {
        if (sentence.rejection) return rejected(sentence.rejection);
    }
    const required = [
        { path: 'headline', segments: headline.segments },
        ...(answer.failure ? [{ path: 'failure', segments: failure.segments }] : []),
        ...steps.map(({ segments }, index) => ({ path: `steps.${index}.segments`, segments })),
    ];
    const blank = required.find(({ segments }) => isBlank(segments));
    if (blank) return rejected({ detail: 'blank', path: blank.path, rejectCase: 'struct' });

    return {
        explanation: {
            failure: answer.failure && failure.segments,
            headline: headline.segments,
            kind: answer.kind,
            // eslint-disable-next-line unicorn/no-null -- the response is JSON, which has no undefined
            note: isBlank(note.segments) ? null : note.segments,
            steps: steps.map(({ instructions, segments }) => ({ instructions, segments })),
        },
        status: 'ok',
    };
}

type ParsedSentence = { segments: Segment[]; rejection?: Rejection };

/** Runs each rule on the segments that it returns, so the card shows the text that the rules read. */
function parseSentence(context: ParseContext, path: string, modelSegments: ModelSegment[]): ParsedSentence {
    const resolved: Segment[] = [];
    for (const segment of modelSegments) {
        const value = toSegment(segment, context);
        if (!value) {
            const detail = segment.type === 'text' ? '' : `${segment.type} ${segment.index}`;
            return { rejection: { detail, path, rejectCase: 'index' }, segments: [] };
        }
        resolved.push(value);
    }
    const segments = separateValues(
        removeSolAfterSolAmounts(
            mergeTexts(resolved).map(segment =>
                segment.type === 'text' ? { ...segment, text: normalizeText(segment.text) } : segment,
            ),
        ),
    );
    const problem = findProblem(segments, context);
    return problem ? { rejection: { ...problem, path }, segments: [] } : { segments };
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

function mergeTexts(segments: Segment[]): Segment[] {
    const merged: Segment[] = [];
    for (const segment of segments) {
        const previous = merged.at(-1);
        if (segment.type === 'text' && previous?.type === 'text') {
            merged[merged.length - 1] = { text: joinTexts(previous.text, segment.text), type: 'text' };
        } else {
            merged.push(segment);
        }
    }
    return merged;
}

// A capital after a full stop starts a sentence, so `failed.` and `It moved` form no domain. `evil.` and `xyz` do.
function joinTexts(first: string, second: string): string {
    const start = second.charAt(0);
    return first.endsWith('.') && start !== start.toLowerCase() ? `${first} ${second}` : first + second;
}

// The card writes the unit after a SOL amount, so the same word from the model would show twice.
function removeSolAfterSolAmounts(segments: Segment[]): Segment[] {
    return segments.map((segment, index) => {
        const previous = segments[index - 1];
        if (segment.type !== 'text' || previous?.type !== 'amount' || previous.amount.asset !== 'sol') return segment;
        const text = segment.text.trimStart();
        const repeatsUnit = text.startsWith(SOL_SYMBOL) && !LETTER_OR_DIGIT.test(text.charAt(SOL_SYMBOL.length));
        return repeatsUnit ? { ...segment, text: text.slice(SOL_SYMBOL.length) } : segment;
    });
}

// The card prints segments with no gap, so two amounts in a row would read as one.
function separateValues(segments: Segment[]): Segment[] {
    return segments
        .filter(segment => segment.type !== 'text' || segment.text !== '')
        .flatMap((segment, index, all): Segment[] => {
            const previous = all[index - 1];
            const followsValue = previous !== undefined && previous.type !== 'text';
            return followsValue && segment.type !== 'text' ? [{ text: ' ', type: 'text' }, segment] : [segment];
        });
}

function isBlank(segments: Segment[]): boolean {
    return segments.every(segment => segment.type === 'text' && segment.text.trim() === '');
}

// 32 bytes in base58 take 32 to 44 characters.
const ADDRESS_LENGTHS = Array.from({ length: 13 }, (_value, index) => 32 + index);
// eslint-disable-next-line no-restricted-syntax -- an address is a base58 run of this length
const ADDRESS_LENGTH_BASE58_RUN = /[1-9A-HJ-NP-Za-km-z]{32,}/;
// eslint-disable-next-line no-restricted-syntax -- digits of every script count, so a character class is needed
const AMOUNT_LIKE_NUMBER = /\p{Nd}{4,}|\p{Nd}[.,'_\s]\p{Nd}/u;
// eslint-disable-next-line no-restricted-syntax -- letters of every script count, so a character class is needed
const LETTER = /\p{L}/u;
// eslint-disable-next-line no-restricted-syntax -- letters and digits of every script count
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

// eslint-disable-next-line no-restricted-syntax -- `12,`, `-`, or `$` before an amount changes the value that a reader sees
const JOINS_NEXT_AMOUNT = /[\p{Nd}.,'_+–$-]$|\p{Nd}\s$/u;
// eslint-disable-next-line no-restricted-syntax -- a separator with no digit after it is punctuation, as in `, then`
const JOINS_PREVIOUS_AMOUNT = /^[.,'_+–-]?\p{Nd}/u;

function findProblem(segments: Segment[], context: ParseContext): Omit<Rejection, 'path'> | undefined {
    const texts = segments.flatMap(segment => (segment.type === 'text' ? [segment.text] : []));
    const address = findMatch(
        ADDRESS_LENGTH_BASE58_RUN,
        texts.map(text => removeLongNames(text, context)),
    );
    if (address !== undefined) return { detail: address, rejectCase: 'address' };
    // No label holds `@`, so each one is a reference, also one that the model misspells, such as `@A0`.
    const reference = texts.find(text => text.includes('@'));
    if (reference !== undefined) return { detail: reference, rejectCase: 'reference' };
    // A space stands for each address and amount, so the text on its two sides forms no domain.
    const parsed = parseModelText(
        { allowedNames: context.labels.map(({ text }) => text), maxLength: MAX_TEXT_LENGTH },
        segments.map(segment => (segment.type === 'text' ? segment.text : ' ')).join(''),
    );
    if (parsed.status === 'rejected') return { detail: parsed.token, rejectCase: parsed.reason };
    const number =
        findMatch(
            AMOUNT_LIKE_NUMBER,
            texts.map(text => removeAllowedNumbers(text, context)),
        ) ?? findTextInAmount(segments);
    return number === undefined ? undefined : { detail: number, rejectCase: 'number' };
}

// An error name such as `AccountNotAssociatedTokenAccount` is a base58 run as long as an address.
function removeLongNames(text: string, { labels }: ParseContext): string {
    return labels
        .filter(label => ADDRESS_LENGTH_BASE58_RUN.test(label.text) && !holdsAddress(label.text))
        .reduce((rest, label) => removeWholeWord(rest, label.text, () => false), text);
}

// Reads each part of the name, because a program can put a letter before an address in the name of an error.
function holdsAddress(name: string): boolean {
    return Array.from(name).some((_character, start) =>
        ADDRESS_LENGTHS.some(length => AddressFromString.is(name.slice(start, start + length))),
    );
}

function findMatch(pattern: RegExp, texts: string[]): string | undefined {
    return texts.flatMap(text => pattern.exec(text)?.[0] ?? []).at(0);
}

/** Finds text that a reader takes for a part of the amount next to it. */
function findTextInAmount(segments: Segment[]): string | undefined {
    return segments
        .flatMap((segment, index) => {
            if (segment.type !== 'text') return [];
            const before = segments[index + 1]?.type === 'amount' && JOINS_NEXT_AMOUNT.exec(segment.text);
            const after = segments[index - 1]?.type === 'amount' && JOINS_PREVIOUS_AMOUNT.exec(segment.text);
            return [before, after].flatMap(match => (match ? [match[0]] : []));
        })
        .at(0);
}

function removeAllowedNumbers(text: string, { customErrorCode, labels }: ParseContext): string {
    const names = labels
        .filter(label => label.source !== 'program' || !AMOUNT_LIKE_NUMBER.test(label.text))
        .flatMap(label => [label.text, ...label.text.split(' ')])
        .filter(name => LETTER.test(name))
        .sort((a, b) => b.length - a.length);
    const codes = customErrorCode === undefined ? [] : [`0x${customErrorCode.toString(16)}`, String(customErrorCode)];
    // A space joins a code to the digits next to it, as in `1 000`, but a count can follow a name, as in `Token-2022 3 times`.
    const textWithoutNames = names.reduce(
        (rest, name) => removeWholeWord(rest, name, (next, afterNext) => next !== ' ' && isInNumber(next, afterNext)),
        text,
    );
    return codes.reduce((rest, code) => removeWholeWord(rest, code, isInNumber), textWithoutNames);
}

function removeWholeWord(text: string, name: string, joins: (next: string, afterNext: string) => boolean): string {
    const lowerText = toLowerCaseOfSameLength(text);
    const lowerName = toLowerCaseOfSameLength(name);
    let result = '';
    let from = 0;
    for (let at = lowerText.indexOf(lowerName); at !== -1; at = lowerText.indexOf(lowerName, from)) {
        const end = at + name.length;
        const isPartOfWord = [
            [text.charAt(at - 1), text.charAt(at - 2)] as const,
            [text.charAt(end), text.charAt(end + 1)] as const,
        ].some(([next, afterNext]) => LETTER_OR_DIGIT.test(next) || joins(next, afterNext));
        result += text.slice(from, at) + (isPartOfWord ? text.slice(at, end) : ' ');
        from = end;
    }
    return result + text.slice(from);
}

// `İ` becomes two characters in lower case, which would move every offset after it.
function toLowerCaseOfSameLength(text: string): string {
    return Array.from(text, character => {
        const lower = character.toLowerCase();
        return lower.length === character.length ? lower : character;
    }).join('');
}

/** Whether the two characters next to a number continue it. */
function isInNumber(next: string, afterNext: string): boolean {
    return AMOUNT_LIKE_NUMBER.test(`0${next}${afterNext}`);
}
