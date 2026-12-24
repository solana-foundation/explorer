import { describe, expect, it } from 'vitest';

import { parseModelText } from '../parse-model-text';

const OPTIONS = { allowedNames: ['USDC', 'Save.Finance Program', 'My-Save.Finance'], maxLength: 60 };

describe('parseModelText', () => {
    it.each([
        ['a sentence', 'Sent the tokens, e.g. to 2 of 3 signers. Then it closed.'],
        ['a domain that a label holds', 'Deposited into save.finance'],
        ['a label in backticks', 'Deposited into `save.finance`'],
        ['a label that holds a domain after a hyphen', 'Deposited into my-save.finance'],
        ['text at the length limit', 'a'.repeat(60)],
    ])('should accept %s', (_case, text) => {
        expect(parseModelText(OPTIONS, text)).toEqual({ status: 'ok', text });
    });

    it.each([
        ['a URL', 'claim at https://localhost'],
        ['a bare domain', 'claim at evil.xyz'],
        ['a name service domain', 'send it to evil.sol'],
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
        ['a handle', 'ask @evil_support'],
    ])('should reject %s', (_case, text) => {
        expect(parseModelText(OPTIONS, text)).toEqual({ reason: 'link', status: 'rejected' });
    });

    it('should reject text over the length limit', () => {
        expect(parseModelText(OPTIONS, 'a'.repeat(61))).toEqual({ reason: 'length', status: 'rejected' });
    });
});
