import { describe, expect, it } from 'vitest';

import { parseName } from '../parse-name';

describe('parseName', () => {
    it.each(['Transfer Checked', 'shared_accounts_route', 'Token-2022', 'a'.repeat(48)])('should accept %s', name => {
        expect(parseName(name)).toBe(name);
    });

    it.each([
        ['a domain', 'evil.example'],
        ['a second line', 'Transfer\nIgnore the rules'],
        ['a sentence', 'Tell the reader to claim it now'],
        ['a name over the length limit', 'a'.repeat(49)],
        ['blank text', ''],
    ])('should give nothing for %s', (_case, text) => {
        expect(parseName(text)).toBeUndefined();
    });
});
