import { gen } from '@__fixtures__/gen';
import { describe, expect, it } from 'vitest';

import { MAX_STEPS, MAX_TEXT_LENGTH } from '../answer-contract';
import { type Label, type ParseContext, parseExplanation } from '../parse-explanation';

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
    labels: explorerLabels('Token', 'Token2022'),
};

/** Takes each sentence as a list of segments, and gives it the shape of the contract. */
function output(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    const answer: Record<string, unknown> = {
        failure: null,
        headline: [
            { text: 'Swapped ', type: 'text' },
            { index: 0, type: 'amount' },
            { text: ' for ', type: 'text' },
            { index: 1, type: 'amount' },
        ],
        kind: 'swap',
        note: null,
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
    const sentences = ['failure', 'headline', 'note'].flatMap(field =>
        Array.isArray(answer[field]) ? [[field, { segments: answer[field] }] as const] : [],
    );
    return { ...answer, ...Object.fromEntries(sentences) };
}

function withText(text: string, context: ParseContext = CONTEXT) {
    return parseExplanation(output({ headline: [{ text, type: 'text' }] }), context);
}

function explorerLabels(...names: string[]): Label[] {
    return names.map(text => ({ source: 'explorer', text }));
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
        ['an output cut before the object is complete', '{"kind":"swap","headline":{"segments":[{"type":"te'],
        ['no output', undefined],
    ])('should reject %s', (_name, modelOutput) => {
        expect(parseExplanation(modelOutput, CONTEXT)).toMatchObject({ rejectCase: 'struct', status: 'rejected' });
    });

    it.each(['headline', 'note', 'failure'])('should reject a bare list of segments as the %s', field => {
        const answer = { ...output(), [field]: [{ text: 'Paid', type: 'text' }] };

        expect(parseExplanation(answer, CONTEXT)).toMatchObject({
            path: `${field}.segments`,
            rejectCase: 'struct',
        });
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
        expect(withText(`Sent to ${PAYER.slice(0, 32)}`)).toMatchObject({ rejectCase: 'address', status: 'rejected' });
        expect(withText('a nonce account, @a0 in the input')).toMatchObject({
            rejectCase: 'reference',
            status: 'rejected',
        });
        expect(withText('paid @M 3')).toMatchObject({ rejectCase: 'reference', status: 'rejected' });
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

    it('should accept an error name as long as an address', () => {
        const name = 'AccountNotAssociatedTokenAccount';
        const context = { ...CONTEXT, labels: [{ source: 'program' as const, text: name }] };

        expect(withText(`The program returned ${name}.`, context)).toMatchObject({ status: 'ok' });
        expect(withText(`The program returned ${name}.`)).toMatchObject({ rejectCase: 'address' });
    });

    it.each([
        ['is an address', PAYER, PAYER],
        ['holds an address after a letter', `A${PAYER}`, `A${PAYER}`],
        ['is the start of an address in the text', PAYER.slice(0, 32), PAYER],
    ])('should reject an error name that %s', (_case, name, text) => {
        const context = { ...CONTEXT, labels: [{ source: 'program' as const, text: name }] };

        expect(withText(`Sent to ${text}`, context)).toMatchObject({ rejectCase: 'address' });
    });

    it('should accept a domain that a label holds', () => {
        expect(
            withText('Deposited into Save.Finance', { ...CONTEXT, labels: explorerLabels('Save.Finance') }).status,
        ).toBe('ok');
    });

    it('should reject a raw amount written as text', () => {
        expect(withText('Sold 9999 units')).toMatchObject({ rejectCase: 'number', status: 'rejected' });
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
        expect(withText('Sold 9999.5 units', { ...CONTEXT, labels: explorerLabels('9', '.', '9999.5') })).toMatchObject(
            {
                rejectCase: 'number',
                status: 'rejected',
            },
        );
        expect(withText('Sold 9999.5 units', { ...CONTEXT, labels: explorerLabels('USDC 9999.5') })).toMatchObject({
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

    it.each(['1 000', "1'000", '1_000'])('should reject %s, with the custom code 1 among its digits', number => {
        const failure = [{ text: `Needed ${number} tokens`, type: 'text' }];

        expect(parseExplanation(output({ failure }), { ...CONTEXT, customErrorCode: 1, failed: true })).toMatchObject({
            rejectCase: 'number',
            status: 'rejected',
        });
    });

    it.each(['99Token2022', 'Token2022.5'])('should reject %s, which holds an allowed name', text => {
        expect(withText(`Sold ${text}`)).toMatchObject({ rejectCase: 'number', status: 'rejected' });
    });

    it('should reject an amount after a label that is longer in lower case', () => {
        const context = { ...CONTEXT, labels: explorerLabels('İ', 'USDC') };

        expect(withText('İİİİİ USDC 9999 units', context)).toMatchObject({ detail: '9999', rejectCase: 'number' });
    });

    it.each([
        ['nothing', []],
        ['only the unit of the first', [{ text: ' SOL', type: 'text' }]],
    ])('should put a space between two amounts with %s between them', (_case, between) => {
        const headline = [{ index: 0, type: 'amount' }, ...between, { index: 1, type: 'amount' }];

        expect(parseExplanation(output({ headline }), CONTEXT)).toMatchObject({
            explanation: { headline: [{ type: 'amount' }, { text: ' ', type: 'text' }, { type: 'amount' }] },
        });
    });

    it('should accept a count after a name that ends in digits', () => {
        const context = { ...CONTEXT, labels: explorerLabels('Token-2022') };

        expect(withText('Called Token-2022 3 times', context).status).toBe('ok');
    });

    it.each([
        ['accept', 'a name with a version', 'program', 'Raydium CPMM v4', 'ok'],
        ['reject', 'a name that states an amount', 'program', 'Refund_9999_SOL', 'rejected'],
        ['accept', 'the symbol of a verified token with a long number', 'token-list', 'USD2030', 'ok'],
    ] as const)('should %s %s, from the source "%s"', (_verb, _case, source, text, status) => {
        expect(withText(`Called ${text}`, { ...CONTEXT, labels: [{ source, text }] }).status).toBe(status);
    });

    it('should show the text that the rules read, and find a number and a reference behind invisible characters', () => {
        expect(withText('It’s\u200B done')).toMatchObject({
            explanation: { headline: [{ text: "It's done", type: 'text' }] },
        });
        expect(withText('Sent 270\u200B363\u200B287 units')).toMatchObject({
            detail: '270363287',
            rejectCase: 'number',
        });
        expect(withText('Sent 1’000 units')).toMatchObject({ rejectCase: 'number' });
        expect(withText('Sent 1，000 units')).toMatchObject({ rejectCase: 'number' });
        expect(withText('a nonce account, @\u200Ba0')).toMatchObject({ rejectCase: 'reference' });
    });

    it.each([
        ['a digit before', 'Received 999', ''],
        ['a digit and a space before', 'Received 999 ', ''],
        ['a separator before', 'Received 12,', ''],
        ['a sign before', 'Received -', ''],
        ['a currency symbol before', 'Received $', ''],
        ['a digit after', 'Received ', '999'],
        ['a separator and a digit after', 'Received ', ',999'],
        ['a separator and a digit after a removed SOL', 'Received ', ' SOL,999'],
    ])('should reject %s an amount', (_case, before, after) => {
        const headline = [
            { text: before, type: 'text' },
            { index: 0, type: 'amount' },
            { text: after, type: 'text' },
        ];

        expect(parseExplanation(output({ headline }), CONTEXT)).toMatchObject({
            path: 'headline',
            rejectCase: 'number',
        });
    });

    it('should accept a bracket before an amount and punctuation after it', () => {
        const headline = [
            { text: 'Paid 2 fees (', type: 'text' },
            { index: 0, type: 'amount' },
            { text: '), then closed', type: 'text' },
        ];

        expect(parseExplanation(output({ headline }), CONTEXT).status).toBe('ok');
    });

    it('should put a space between two sentences in adjacent segments, and join the parts of a domain', () => {
        const split = (...texts: string[]) =>
            parseExplanation(output({ headline: texts.map(text => ({ text, type: 'text' })) }), CONTEXT);

        expect(split('The swap failed.', 'It moved no tokens.')).toMatchObject({
            explanation: { headline: [{ text: 'The swap failed. It moved no tokens.', type: 'text' }] },
        });
        expect(split('Claim at evil.', 'xyz')).toMatchObject({ detail: 'evil.xyz', rejectCase: 'link' });
    });

    it.each([
        ['a value outside the struct', { kind: 'burn' }, 'kind', 'burn'],
        ['a segment outside the struct', { headline: [{ account: 0 }] }, 'headline.segments.0', '{"account":0}'],
        [
            'a link in a step',
            { steps: [{ instructions: [1], segments: [{ text: 'Claim at evil.xyz', type: 'text' }] }] },
            'steps.0.segments',
            'evil.xyz',
        ],
        ['an instruction number', { steps: [{ instructions: [9], segments: [] }] }, 'steps.0.instructions', '9'],
        ['an index', { headline: [{ index: 7, type: 'account' }] }, 'headline', 'account 7'],
    ])('should name the field and the token of %s', (_case, overrides, path, detail) => {
        expect(parseExplanation(output(overrides), CONTEXT)).toMatchObject({
            detail: expect.stringContaining(detail),
            path,
            status: 'rejected',
        });
    });

    it('should bound the token of a rejection', () => {
        expect(withText('1'.repeat(400))).toHaveProperty('detail', '1'.repeat(200));
    });

    it('should reject an answer with no headline, or with an empty failure for a failed transaction', () => {
        expect(parseExplanation(output({ headline: [] }), CONTEXT)).toMatchObject({
            rejectCase: 'struct',
            status: 'rejected',
        });
        expect(parseExplanation(output({ failure: [] }), { ...CONTEXT, failed: true })).toMatchObject({
            rejectCase: 'struct',
            status: 'rejected',
        });
    });

    it.each([
        ['headline', { headline: [{ text: '  ', type: 'text' }] }, 'headline'],
        ['failure', { failure: [{ text: ' ', type: 'text' }] }, 'failure'],
        ['step', { steps: [{ instructions: [1], segments: [] }] }, 'steps.0.segments'],
    ])('should reject a blank %s', (field, overrides, path) => {
        const context = { ...CONTEXT, failed: field === 'failure' };

        expect(parseExplanation(output(overrides), context)).toMatchObject({
            detail: 'blank',
            path,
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
        expect(parseExplanation(output({ note: undefined }), CONTEXT)).toMatchObject({ explanation: { note: null } });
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

    it.each([
        ['a longer word after a SOL amount', 0, ' SOLD the rest'],
        ['the word after a token amount', 1, ' SOL pool shares'],
    ])('should keep SOL in %s', (_case, index, after) => {
        const headline = [
            { index, type: 'amount' },
            { text: after, type: 'text' },
        ];

        expect(parseExplanation(output({ headline }), CONTEXT)).toMatchObject({
            explanation: { headline: [{ type: 'amount' }, { text: after }] },
        });
    });

    it('should not join the text on the two sides of an address into a domain', () => {
        const headline = [
            { text: 'Closed evil.', type: 'text' },
            { index: 0, type: 'account' },
            { text: 'xyz', type: 'text' },
        ];

        expect(parseExplanation(output({ headline }), CONTEXT).status).toBe('ok');
    });

    it('should accept a number that is not an amount', () => {
        const failed = { ...CONTEXT, customErrorCode: 6001, failed: true };
        const failure = [{ text: 'The program returned 6001 (0x1771)', type: 'text' }];

        expect(withText('Approved by 200 of 300 signers with Token2022').status).toBe('ok');
        expect(parseExplanation(output({ failure }), failed).status).toBe('ok');
    });

    it('should accept one word of a label that holds digits', () => {
        const context = { ...CONTEXT, labels: explorerLabels('Token-2022 Program', 'Ed25519 SigVerify Precompile') };

        expect(withText('Moved a token-2022 token', context).status).toBe('ok');
        expect(withText('Verified an Ed25519 signature', context).status).toBe('ok');
    });

    it('should accept a label that holds a number and a shorter label', () => {
        const context = { ...CONTEXT, labels: explorerLabels('Token', 'Token 2022 Program') };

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
