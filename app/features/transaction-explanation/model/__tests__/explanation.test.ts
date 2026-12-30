import { gen } from '@__fixtures__/gen';
import { is } from 'superstruct';
import { describe, expect, it } from 'vitest';

import { PROMPT_VERSION } from '../../config';
import { ExplanationResponseStruct } from '../explanation';

const ADDRESS = gen.address(1);

function withHeadline(...headline: unknown[]) {
    return { explanation: { failure: null, headline, kind: 'other', note: null, steps: [] }, status: 'ok' };
}

// The bodies that caches can hold for this version. An edit of one needs a new PROMPT_VERSION.
const CACHED_BODIES = [
    ...['swap', 'transfer', 'stake', 'vote', 'mint', 'deploy', 'other'].map(kind => ({
        explanation: {
            failure: [{ text: 'x', type: 'text' }],
            headline: [
                { text: 'x', type: 'text' },
                { address: ADDRESS, type: 'address' },
                { amount: { amount: '0.5', asset: 'sol' }, type: 'amount' },
                { amount: { amount: '1000000', asset: 'token', mint: ADDRESS }, type: 'amount' },
            ],
            kind,
            note: [{ text: 'x', type: 'text' }],
            steps: [{ instructions: [1], segments: [{ text: 'x', type: 'text' }] }],
        },
        status: 'ok',
    })),
    withHeadline(),
    { status: 'rejected' },
    { status: 'too-large' },
];

describe('ExplanationResponseStruct', () => {
    it('should accept each body that caches hold for PROMPT_VERSION', () => {
        const refused = CACHED_BODIES.filter(body => !is(body, ExplanationResponseStruct));

        expect({ refused, version: PROMPT_VERSION }).toEqual({ refused: [], version: '1' });
    });

    it.each([
        ['an address', { address: 'not-an-address', type: 'address' }],
        ['the mint of an amount', { amount: { amount: '1', asset: 'token', mint: 'x' }, type: 'amount' }],
        ['an amount', { amount: { amount: 'one', asset: 'sol' }, type: 'amount' }],
    ])('should refuse a body with %s that the card cannot read', (_name, segment) => {
        expect(is(withHeadline(segment), ExplanationResponseStruct)).toBe(false);
    });
});
