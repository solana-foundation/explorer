import { describe, expect, it } from 'vitest';

import { parseModelText } from '../parse-model-text';

const OPTIONS = { allowedNames: ['USDC', 'Save.Finance Program', 'My-Save.Finance'], maxLength: 60 };

describe('parseModelText', () => {
    it.each([
        ['a sentence', 'Sent the tokens, e.g. to 2 of 3 signers. Then it closed.'],
        ['a domain that a label holds', 'Deposited into save.finance'],
        ['a label in backticks', 'Deposited into `save.finance`'],
        ['a label that holds a domain after a hyphen', 'Deposited into my-save.finance'],
        ['an @ before two characters', 'the rate @ab'],
        ['text at the length limit', 'a'.repeat(60)],
    ])('should accept %s', (_case, text) => {
        expect(parseModelText(OPTIONS, text)).toEqual({ status: 'ok', text });
    });

    it('should return the form that it checked, in ASCII where a character has an ASCII form', () => {
        const text = 'It’s a “route”\u00A0— the usual path… for 2−3\u200B pools → done';

        expect(parseModelText(OPTIONS, text)).toEqual({
            status: 'ok',
            text: 'It\'s a "route" — the usual path... for 2-3 pools → done',
        });
    });

    it('should accept a character outside ASCII only as part of an allowed name', () => {
        const options = { ...OPTIONS, allowedNames: ['USD₮0'] };

        expect(parseModelText(options, 'Paid USD₮0.').status).toBe('ok');
        expect(parseModelText(options, 'Paid ₮.')).toEqual({ reason: 'character', status: 'rejected', token: '₮' });
    });

    it.each([
        ['a look-alike letter', 'claim at evil.c\u043Em', '\u043E'],
        ['a look-alike full stop', 'claim at evil\uA4F8com', '\uA4F8'],
        ['a combining mark', 'claim at evil.co\u0307m', '\u022F'],
    ])('should reject %s', (_case, text, token) => {
        expect(parseModelText(OPTIONS, text)).toEqual({ reason: 'character', status: 'rejected', token });
    });

    it.each([
        ['a URL', 'claim at https://localhost'],
        ['a bare domain', 'claim at evil.xyz'],
        ['a name service domain', 'send it to evil.sol'],
        ['a name service domain that only a wallet resolves', 'send it to evil.glow'],
        ['a domain with a path', 'join t.me/x'],
        ['a domain that starts with a label', 'claim at usdc.com'],
        ['a domain with a fullwidth full stop', 'claim at evil．com'],
        ['a domain with an invisible character', 'claim at evil.\u200Bcom'],
        ['a domain with an ignorable character that is no format character', 'claim at evil.c\u034Fom'],
        ['a domain in another script', 'claim at пример.рф'],
        ['a domain whose label ends in a combining mark', 'claim at हिंदी.com'],
        ['a domain in ASCII symbols', 'claim at <evil.com>'],
        ['a domain before a symbol and a word', 'claim at evil.com→now'],
        ['a domain before an underscore', 'claim at evil.com_'],
        ['a domain before a hyphen', 'claim at evil.com-now'],
        ['a domain whose label is a symbol', 'claim at 💩.la'],
        ['a handle of three characters', 'ask @abc'],
    ])('should reject %s', (_case, text) => {
        expect(parseModelText(OPTIONS, text)).toMatchObject({ reason: 'link', status: 'rejected' });
    });

    it('should reject text over the length limit', () => {
        expect(parseModelText(OPTIONS, 'a'.repeat(61))).toMatchObject({ reason: 'length', status: 'rejected' });
    });
});
