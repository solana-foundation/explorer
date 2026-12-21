import { describe, expect, it } from 'vitest';

import { fromBase64 } from '@/app/shared/lib/bytes';

import { GENESIS_IDL } from '../../__tests__/__fixtures__/genesis-idl';
import {
    ALWAYS_CLAIM_START_LOCK,
    CANCELLED_LOCK,
    PAUSED_NOW_LOCK,
    TEAM_LOCK,
} from '../../__tests__/__fixtures__/lock-accounts';
import { decodeVestingLock } from '../decode-vesting-lock';

describe('decodeVestingLock', () => {
    it('should decode a lock with the Genesis IDL', () => {
        // The Team lock of the devnet test token in genesis-vesting-kit docs/test-token.md, as fetched on 2026-10-28.
        expect(decodeVestingLock(GENESIS_IDL, fromBase64(TEAM_LOCK.base64))).toEqual({
            allocation: 400_000_000_000_000n,
            amountClaimed: 141_666_666_666_667n,
            // The program triggers the end condition on a cancel or when the schedule ends; neither has happened.
            claimEndCondition: { kind: 'Triggered', time: undefined, triggeredAt: undefined },
            claimSchedule: {
                cliffAmountBps: 2_500,
                // The program stamps a time condition with its time once a claim finds it passed.
                cliffCondition: { kind: 'TimeAbsolute', time: 1_791_405_112n, triggeredAt: 1_791_405_112n },
                duration: 259_200n,
                period: 3_600n,
                startCondition: { kind: 'TimeAbsolute', time: 1_791_405_112n, triggeredAt: 1_791_405_112n },
            },
            claimStartCondition: { kind: 'TimeAbsolute', time: 1_791_401_452n, triggeredAt: 1_791_401_452n },
            extensions: {
                cancelable: false,
                cancelableByRecipient: false,
                pausable: false,
                transferable: false,
                transferableByRecipient: false,
            },
            failed: false,
            genesis: '9BMM3hSm7s2v79qsPYAi7z8rVdDkddSRqC8tBY6TF59d',
            mint: '6LNGVeWcQVKDPNktwSJNFXe3Y5HYWVPWJFnggjSbTFYu',
            paused: false,
            pausedAt: 0n,
            recipient: 'Tes1zkZkXhgTaMFqVgbgvMsVkRJpq4Y6g54SbDBeKVV',
            totalSecondsPaused: 0n,
        });
    });

    it('should keep a configured time only on TimeAbsolute conditions', () => {
        const lock = decodeVestingLock(GENESIS_IDL, fromBase64(ALWAYS_CLAIM_START_LOCK.base64));

        expect(lock?.claimStartCondition).toEqual({ kind: 'Always', time: undefined, triggeredAt: undefined });
    });

    it('should read when a condition fired from its triggered timestamp', () => {
        // A cancel stamps the end condition with the time it happened.
        const lock = decodeVestingLock(GENESIS_IDL, fromBase64(CANCELLED_LOCK.base64));

        expect(lock?.claimEndCondition.triggeredAt).toBe(1_791_402_067n);
    });

    it('should decode the pause state and the policy flags', () => {
        const lock = decodeVestingLock(GENESIS_IDL, fromBase64(PAUSED_NOW_LOCK.base64));

        expect(lock).toMatchObject({ extensions: { pausable: true }, paused: true, pausedAt: 1_793_216_031n });
    });

    it('should return undefined for another Genesis account', () => {
        const data = fromBase64(TEAM_LOCK.base64);
        data[0] = 18;

        expect(decodeVestingLock(GENESIS_IDL, data)).toBeUndefined();
    });

    it('should return undefined for a lock cut short', () => {
        expect(decodeVestingLock(GENESIS_IDL, fromBase64(TEAM_LOCK.base64).slice(0, 100))).toBeUndefined();
    });
});
