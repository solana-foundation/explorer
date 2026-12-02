import { address } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { getSquadsVaultCheckUrl } from '../vault-check-endpoint';

describe('getSquadsVaultCheckUrl', () => {
    it('should build the isSquadV2 URL for the address', () => {
        expect(getSquadsVaultCheckUrl(address('11111111111111111111111111111111'))).toBe(
            'https://4fnetmviidiqkjzenwxe66vgoa0soerr.lambda-url.us-east-1.on.aws/isSquadV2/11111111111111111111111111111111',
        );
    });
});
