import { address } from '@solana/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { decodeLock, GENESIS_IDL } from '../../__tests__/__fixtures__/genesis-idl';
import { CANCELLED_LOCK, TEAM_LOCK } from '../../__tests__/__fixtures__/lock-accounts';
import { GENESIS_PROGRAM_ADDRESS } from '../../lib/program-id';
import { fetchVestingLocks } from '../fetch-vesting-locks';

const getProgramAccounts = vi.hoisted(() => vi.fn());

vi.mock('@entities/cluster', () => ({ getRpc: () => ({ getProgramAccounts }) }));

describe('fetchVestingLocks', () => {
    beforeEach(() => {
        getProgramAccounts.mockReset();
    });

    it('should ask for the lock accounts of one mint and decode them with the IDL', async () => {
        getProgramAccounts.mockReturnValue({
            send: async () => [{ account: { data: [TEAM_LOCK.base64, 'base64'] }, pubkey: TEAM_LOCK.address }],
        });

        const locks = await fetchVestingLocks('https://rpc.test', MINT, GENESIS_IDL);

        expect(getProgramAccounts).toHaveBeenCalledWith(GENESIS_PROGRAM_ADDRESS, {
            encoding: 'base64',
            filters: [
                // The ClaimScheduleBucketV2 key, 29, in base58, and the mint's offset, both from the IDL.
                { memcmp: { bytes: 'W', encoding: 'base58', offset: 0n } },
                { memcmp: { bytes: MINT, encoding: 'base58', offset: 80n } },
            ],
        });
        expect(locks).toEqual([{ account: decodeLock(TEAM_LOCK), address: TEAM_LOCK.address }]);
    });

    it('should leave out an account that does not decode as a lock', async () => {
        // The filters make this unlikely; the RPC is still not the authority on what a lock is.
        const truncated = btoa(atob(CANCELLED_LOCK.base64).slice(0, 100));
        getProgramAccounts.mockReturnValue({
            send: async () => [
                { account: { data: [truncated, 'base64'] }, pubkey: CANCELLED_LOCK.address },
                { account: { data: [TEAM_LOCK.base64, 'base64'] }, pubkey: TEAM_LOCK.address },
            ],
        });

        const locks = await fetchVestingLocks('https://rpc.test', MINT, GENESIS_IDL);

        expect(locks.map(({ address }) => address)).toEqual([TEAM_LOCK.address]);
    });
});

const MINT = address('6LNGVeWcQVKDPNktwSJNFXe3Y5HYWVPWJFnggjSbTFYu');
