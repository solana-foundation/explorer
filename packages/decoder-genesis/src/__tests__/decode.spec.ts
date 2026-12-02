import { describe, expect, it } from 'vitest';

import { decodeClaimScheduleBucketV2, isClaimScheduleBucketV2 } from '../decode';
import { CLAIM_SCHEDULE_BUCKET_V2_SIZE, claimScheduleBucketV2Decoder, ConditionType } from '../layout';
import { ALWAYS_CLAIM_START_LOCK_BASE64, bytes, TEAM_LOCK_BASE64 } from './fixtures';

describe('claimScheduleBucketV2Decoder', () => {
    it('should span the fixed size of the Rust struct', () => {
        expect(claimScheduleBucketV2Decoder.fixedSize).toBe(CLAIM_SCHEDULE_BUCKET_V2_SIZE);
    });
});

describe('decodeClaimScheduleBucketV2', () => {
    it('should decode every field of a lock with TimeAbsolute conditions', () => {
        expect(decodeClaimScheduleBucketV2(bytes(TEAM_LOCK_BASE64))).toEqual({
            allocation: 400_000_000_000_000n,
            amountClaimed: 141_666_666_666_667n,
            claimEndCondition: { conditionType: ConditionType.Triggered, time: undefined, triggeredAt: undefined },
            claimSchedule: {
                cliffAmountBps: 2500,
                cliffCondition: {
                    conditionType: ConditionType.TimeAbsolute,
                    time: 1791405112n,
                    triggeredAt: 1791405112n,
                },
                duration: 259_200n,
                period: 3_600n,
                startCondition: {
                    conditionType: ConditionType.TimeAbsolute,
                    time: 1791405112n,
                    triggeredAt: 1791405112n,
                },
            },
            claimStartCondition: {
                conditionType: ConditionType.TimeAbsolute,
                time: 1791401452n,
                triggeredAt: 1791401452n,
            },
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

    it('should leave the time of a non-TimeAbsolute condition undefined', () => {
        const lock = decodeClaimScheduleBucketV2(bytes(ALWAYS_CLAIM_START_LOCK_BASE64));

        expect(lock?.claimStartCondition).toEqual({
            conditionType: ConditionType.Always,
            time: undefined,
            triggeredAt: undefined,
        });
    });

    it('should return undefined for another account kind or truncated data', () => {
        const otherKey = bytes(TEAM_LOCK_BASE64);
        otherKey[0] = 18;

        expect(isClaimScheduleBucketV2(otherKey)).toBe(false);
        expect(decodeClaimScheduleBucketV2(otherKey)).toBeUndefined();
        expect(decodeClaimScheduleBucketV2(bytes(TEAM_LOCK_BASE64).subarray(0, 900))).toBeUndefined();
    });
});
