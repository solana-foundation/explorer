import { MAX_STEPS } from './answer-contract';
import type { ParseContext } from './parse-explanation';

/** A sample answer in the format of the model, so `parseExplanation` checks it like a real one. */
export function buildStubAnswer({ amounts, failed, instructionCount }: ParseContext): unknown {
    return {
        // eslint-disable-next-line unicorn/no-null -- the model answers JSON, which has no undefined
        failure: failed ? [text('Sample failure text.')] : null,
        headline: [
            { index: 0, type: 'account' },
            ...(amounts.length > 0 ? [text(' moved '), { index: 0, type: 'amount' }] : [text(' sent a transaction')]),
        ],
        kind: 'other',
        note: [text('Sample text from the stub. No model wrote it.')],
        steps: Array.from({ length: Math.min(instructionCount, MAX_STEPS) }, (_, index) => ({
            instructions: [index + 1],
            segments: [text('Sample step')],
        })),
    };
}

function text(value: string) {
    return { text: value, type: 'text' };
}
