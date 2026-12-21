import type { RootNode } from 'codama';
import { describe, expect, it } from 'vitest';

import { GENESIS_IDL } from '../../__tests__/__fixtures__/genesis-idl';
import { getVestingLockFilters } from '../vesting-lock-filters';

describe('getVestingLockFilters', () => {
    it('should read the lock discriminator and the mint offset from the IDL', () => {
        // The program's layout: key ClaimScheduleBucketV2 = 29 in byte 0. bucket.base_mint follows the key and its
        // padding (8 bytes), the bucket's bump, index, fee type and padding (8), the genesis address (32) and four
        // u64 amounts (32).
        expect(getVestingLockFilters(GENESIS_IDL)).toEqual({
            discriminator: { bytes: Uint8Array.of(29), offset: 0 },
            mintOffset: 80,
        });
    });

    it('should throw when the IDL has no lock account', () => {
        const idl = { ...GENESIS_IDL, program: { ...GENESIS_IDL.program, accounts: [] } } as RootNode;

        expect(() => getVestingLockFilters(idl)).toThrow('no claimScheduleBucketV2 account');
    });
});
