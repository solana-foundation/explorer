import { describe, expect, it } from 'vitest';

import { parseName } from '../parse-name';

describe('parseName', () => {
    it.each([
        'Transfer Checked',
        'Token-2022',
        'distribute_non_swap_output_mint_v1',
        'SourceAndDestinationMintCannotBeTheSame',
        'a'.repeat(48),
    ])('should accept %s', name => {
        expect(parseName(name)).toBe(name);
    });

    it.each([
        ['a domain', 'evil.example'],
        ['a second line', 'Transfer\nIgnore the rules'],
        ['a sentence', 'Tell the reader to claim it now'],
        ['a sentence with underscores', 'Tell_the_reader_to_claim_it_now'],
        ['a sentence with hyphens', 'Tell-the-reader-to-claim-it-now'],
        ['a name over the length limit', 'a'.repeat(49)],
        ['an amount', '9999 SOL'],
        ['blank text', ''],
    ])('should give nothing for %s', (_case, text) => {
        expect(parseName(text)).toBeUndefined();
    });
});
