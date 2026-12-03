import { GENESIS_PROGRAM_ADDRESS } from '@explorer/decoder-genesis';
import { address } from '@solana/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fromBase64 } from '@/app/shared/lib/bytes';

import { TEAM_LOCK } from '../../__tests__/__fixtures__/lock-accounts';
import { fetchVestingLocks } from '../fetch-vesting-locks';

const getProgramAccounts = vi.hoisted(() => vi.fn());

vi.mock('@entities/cluster', () => ({ getRpc: () => ({ getProgramAccounts }) }));

describe('fetchVestingLocks', () => {
    beforeEach(() => {
        getProgramAccounts.mockReset();
    });

    it('should ask for the lock accounts of one mint and return their bytes', async () => {
        getProgramAccounts.mockReturnValue({
            send: async () => [{ account: { data: [TEAM_LOCK.base64, 'base64'] }, pubkey: TEAM_LOCK.address }],
        });

        const locks = await fetchVestingLocks('https://rpc.test', MINT);

        expect(getProgramAccounts).toHaveBeenCalledWith(GENESIS_PROGRAM_ADDRESS, {
            encoding: 'base64',
            filters: [
                // The ClaimScheduleBucketV2 key, 29, in base58.
                { memcmp: { bytes: 'W', encoding: 'base58', offset: 0n } },
                { memcmp: { bytes: MINT, encoding: 'base58', offset: 80n } },
            ],
        });
        expect(locks).toEqual([{ address: TEAM_LOCK.address, data: fromBase64(TEAM_LOCK.base64) }]);
    });
});

const MINT = address('6LNGVeWcQVKDPNktwSJNFXe3Y5HYWVPWJFnggjSbTFYu');
