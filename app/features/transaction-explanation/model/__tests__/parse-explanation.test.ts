import { gen } from '@__fixtures__/gen';
import { describe, expect, it } from 'vitest';

import { MAX_STEPS, MAX_TEXT_LENGTH } from '../answer-contract';
import { type ParseContext, parseExplanation } from '../parse-explanation';

const PAYER = gen.address(1);
const MINT = gen.mint(1);

const CONTEXT: ParseContext = {
    accounts: [PAYER, MINT],
    amounts: [
        { amount: '0.000042665', asset: 'sol' },
        { amount: '270.363287', asset: 'token', mint: MINT },
    ],
    customErrorCode: undefined,
    failed: false,
    instructionCount: 3,
    labels: ['Token', 'Token2022'],
};

function output(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        failure: null,
        headline: [
            { text: 'Swapped ', type: 'text' },
            { index: 0, type: 'amount' },
            { text: ' for ', type: 'text' },
            { index: 1, type: 'amount' },
        ],
        kind: 'swap',
        steps: [
            {
                instructions: [2, 3],
                segments: [
                    { index: 0, type: 'account' },
                    { text: ' sold the SOL', type: 'text' },
                ],
            },
        ],
        ...overrides,
    };
}

function withText(text: string, context: ParseContext = CONTEXT) {
    return parseExplanation(output({ headline: [{ text, type: 'text' }] }), context);
}

describe('parseExplanation', () => {
    it('should replace each index with the value at that index, and keep native SOL without a mint', () => {
        expect(parseExplanation(output(), CONTEXT)).toEqual({
            explanation: {
                failure: null,
                headline: [
                    { text: 'Swapped ', type: 'text' },
                    { amount: { amount: '0.000042665', asset: 'sol' }, type: 'amount' },
                    { text: ' for ', type: 'text' },
                    { amount: { amount: '270.363287', asset: 'token', mint: MINT }, type: 'amount' },
                ],
                kind: 'swap',
                note: null,
                steps: [
                    {
                        instructions: [2, 3],
                        segments: [
                            { address: PAYER, type: 'address' },
                            { text: ' sold the SOL', type: 'text' },
                        ],
                    },
                ],
            },
            status: 'ok',
        });
    });

    it.each([
        ['an index that is a string', output({ headline: [{ index: '0', type: 'account' }] })],
        ['an output cut before the object is complete', '{"kind":"swap","headline":[{"type":"te'],
        ['no output', undefined],
    ])('should reject %s', (_name, modelOutput) => {
        expect(parseExplanation(modelOutput, CONTEXT)).toMatchObject({ rejectCase: 'struct', status: 'rejected' });
    });

    it.each([
        ['an account index', { headline: [{ index: 2, type: 'account' }] }, 'index'],
        ['an amount index', { headline: [{ index: -1, type: 'amount' }] }, 'index'],
        ['an instruction number', { steps: [{ instructions: [4], segments: [] }] }, 'instruction'],
        [
            'an account index in a step',
            { steps: [{ instructions: [1], segments: [{ index: 2, type: 'account' }] }] },
            'index',
        ],
        ['the instruction number zero', { steps: [{ instructions: [0], segments: [] }] }, 'instruction'],
    ])('should reject %s outside the transaction', (_name, overrides, rejectCase) => {
        expect(parseExplanation(output(overrides), CONTEXT)).toMatchObject({ rejectCase, status: 'rejected' });
    });

    it('should reject an address or a reference written as text', () => {
        expect(withText(`Sent to ${PAYER}`)).toMatchObject({ rejectCase: 'address', status: 'rejected' });
        expect(withText('a nonce account, @a0 in the input')).toMatchObject({
            rejectCase: 'reference',
            status: 'rejected',
        });
        expect(withText('paid @m3')).toMatchObject({ rejectCase: 'reference', status: 'rejected' });
    });

    it.each([
        ['a link', { headline: [{ text: 'Claim at evil.xyz', type: 'text' }] }, 'link'],
        [
            'a link in a step',
            { steps: [{ instructions: [1], segments: [{ text: 'Claim at evil.xyz', type: 'text' }] }] },
            'link',
        ],
        [
            'a sentence over the length limit',
            { headline: [{ text: 'a '.repeat(MAX_TEXT_LENGTH), type: 'text' }] },
            'length',
        ],
        [
            'more steps than the limit',
            { steps: Array(MAX_STEPS + 1).fill({ instructions: [1], segments: [] }) },
            'steps',
        ],
    ])('should reject %s, and keep the raw answer', (_case, overrides, rejectCase) => {
        const parsed = parseExplanation(output(overrides), CONTEXT);

        expect(parsed).toMatchObject({ rejectCase, status: 'rejected' });
        expect(parsed).toHaveProperty('raw', JSON.stringify(output(overrides)).slice(0, 1000));
    });

    it('should accept a domain that a label holds', () => {
        expect(withText('Deposited into Save.Finance', { ...CONTEXT, labels: ['Save.Finance'] }).status).toBe('ok');
    });

    it('should reject a raw amount written as text', () => {
        expect(withText('Sold 270363287 units')).toMatchObject({ rejectCase: 'number', status: 'rejected' });
        expect(withText('Sold 270.363287 ANSEM')).toMatchObject({ rejectCase: 'number', status: 'rejected' });
    });

    it('should reject an address or an amount that two text segments form together', () => {
        const split = (first: string, second: string) =>
            parseExplanation(output({ headline: [first, second].map(text => ({ text, type: 'text' })) }), CONTEXT);

        expect(split(PAYER.slice(0, 22), PAYER.slice(22))).toMatchObject({ rejectCase: 'address', status: 'rejected' });
        expect(split('Sold 999', '999 units')).toMatchObject({ rejectCase: 'number', status: 'rejected' });
    });

    it('should reject an amount that holds the digits of the custom code or of a label', () => {
        const failure = [{ text: 'Tried to send 1111.11 tokens', type: 'text' }];
        const failed = { ...CONTEXT, customErrorCode: 1, failed: true };

        expect(parseExplanation(output({ failure }), failed)).toMatchObject({
            rejectCase: 'number',
            status: 'rejected',
        });
        expect(withText('Sold 9999.5 units', { ...CONTEXT, labels: ['9', '.', '9999.5'] })).toMatchObject({
            rejectCase: 'number',
            status: 'rejected',
        });
        expect(withText('Sold 9999.5 units', { ...CONTEXT, labels: ['USDC 9999.5'] })).toMatchObject({
            rejectCase: 'number',
            status: 'rejected',
        });
    });

    it('should reject an amount written with grouped digits or with digits outside ASCII', () => {
        expect(withText('Sent 1 000 000 units')).toMatchObject({ rejectCase: 'number', status: 'rejected' });
        expect(withText('Sent １２３４５ units')).toMatchObject({ rejectCase: 'number', status: 'rejected' });
    });

    it('should reject two digits that a comma joins, with the digits of the custom code among them', () => {
        const failure = [{ text: 'Tried to send 5,000 tokens', type: 'text' }];

        expect(withText('Sold 3,4 units')).toMatchObject({ rejectCase: 'number', status: 'rejected' });
        expect(parseExplanation(output({ failure }), { ...CONTEXT, customErrorCode: 5, failed: true })).toMatchObject({
            rejectCase: 'number',
            status: 'rejected',
        });
    });

    it('should reject an answer with no headline, or with an empty failure for a failed transaction', () => {
        expect(parseExplanation(output({ headline: [] }), CONTEXT)).toMatchObject({
            rejectCase: 'struct',
            status: 'rejected',
        });
        expect(parseExplanation(output({ headline: [{ text: '  ', type: 'text' }] }), CONTEXT)).toMatchObject({
            rejectCase: 'struct',
            status: 'rejected',
        });
        expect(parseExplanation(output({ failure: [] }), { ...CONTEXT, failed: true })).toMatchObject({
            rejectCase: 'struct',
            status: 'rejected',
        });
    });

    it('should hold the note as segments, and hold no note for a blank or absent one', () => {
        const note = [
            { text: 'Advanced the nonce of ', type: 'text' },
            { index: 0, type: 'account' },
        ];

        expect(parseExplanation(output({ note }), CONTEXT)).toMatchObject({
            explanation: { note: [note[0], { address: CONTEXT.accounts[0], type: 'address' }] },
        });
        expect(parseExplanation(output({ note: [{ text: ' ', type: 'text' }] }), CONTEXT)).toMatchObject({
            explanation: { note: null },
        });
        expect(parseExplanation(output(), CONTEXT)).toMatchObject({ explanation: { note: null } });
    });

    it('should reject a note that states an amount as text', () => {
        expect(
            parseExplanation(output({ note: [{ text: 'Paid 0.5 SOL of rent', type: 'text' }] }), CONTEXT),
        ).toMatchObject({ rejectCase: 'number', status: 'rejected' });
    });

    it('should name each instruction of a step once', () => {
        const parsed = parseExplanation(
            output({ steps: [{ instructions: [1, 1, 2], segments: [{ text: 'Paid', type: 'text' }] }] }),
            CONTEXT,
        );

        expect(parsed).toMatchObject({ explanation: { steps: [{ instructions: [1, 2] }] } });
    });

    it('should remove the SOL that the model writes after a SOL amount', () => {
        const headline = [
            { text: 'Paid ', type: 'text' },
            { index: 0, type: 'amount' },
            { text: ' SOL to ', type: 'text' },
            { index: 0, type: 'account' },
        ];

        expect(parseExplanation(output({ headline }), CONTEXT)).toMatchObject({
            explanation: { headline: [{ text: 'Paid ' }, { type: 'amount' }, { text: ' to ' }, { type: 'address' }] },
        });
    });

    it('should accept a number that is not an amount', () => {
        const failed = { ...CONTEXT, customErrorCode: 6001, failed: true };
        const failure = [{ text: 'The program returned 6001 (0x1771)', type: 'text' }];

        expect(withText('Approved by 2 of 3 signers with Token2022').status).toBe('ok');
        expect(parseExplanation(output({ failure }), failed).status).toBe('ok');
    });

    it('should accept one word of a label that holds digits', () => {
        const context = { ...CONTEXT, labels: ['Token-2022 Program', 'Ed25519 SigVerify Precompile'] };

        expect(withText('Moved a Token-2022 token', context).status).toBe('ok');
        expect(withText('Verified an Ed25519 signature', context).status).toBe('ok');
    });

    it('should accept a label that holds a number and a shorter label', () => {
        const context = { ...CONTEXT, labels: ['Token', 'Token 2022 Program'] };

        expect(withText('Used the Token 2022 Program', context).status).toBe('ok');
    });

    it('should reject a failure field that disagrees with the status of the transaction', () => {
        const failure = [{ text: 'Slippage exceeded', type: 'text' }];

        expect(parseExplanation(output({ failure }), CONTEXT)).toMatchObject({
            rejectCase: 'failure',
            status: 'rejected',
        });
        expect(parseExplanation(output(), { ...CONTEXT, failed: true })).toMatchObject({
            rejectCase: 'failure',
            status: 'rejected',
        });
    });
});
