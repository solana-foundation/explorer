import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { PROMPT_VERSION } from '../../config';
import { PROMPT } from '../answer-contract';

describe('PROMPT', () => {
    it('should change PROMPT_VERSION with every edit of the prompt', () => {
        const hash = createHash('sha256').update(PROMPT).digest('hex').slice(0, 12);

        expect({ hash, version: PROMPT_VERSION }).toEqual({ hash: '540d04223006', version: '1' });
    });
});
