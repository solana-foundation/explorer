import { describe, expect, it } from 'vitest';

import { invariant } from '@/app/shared/lib/invariant';

import { getMockAccountWithNFTData } from '../../mocks';
import { extractMetaplexMetadata } from '../metaplexMetadata';

describe('extractMetaplexMetadata', () => {
    it('should return the decoded metadata fields with options unwrapped', () => {
        const parsed = getMockAccountWithNFTData().data.parsed;
        invariant(parsed, 'expected parsed account data');

        expect(extractMetaplexMetadata(parsed)).toMatchObject({
            collection: null,
            editionNonce: 252,
            name: 'USD Coin',
            tokenStandard: null,
        });
    });
});
