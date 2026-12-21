import { describe, expect, it } from 'vitest';

import { VOTE_PROGRAM_ADDRESS } from '../index.js';

describe('VOTE_PROGRAM_ADDRESS', () => {
    it('should be the vote program address', () => {
        expect(VOTE_PROGRAM_ADDRESS).toBe('Vote111111111111111111111111111111111111111');
    });
});
