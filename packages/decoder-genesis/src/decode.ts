import { type ReadonlyUint8Array } from '@solana/kit';

import {
    CLAIM_SCHEDULE_BUCKET_V2_KEY,
    CLAIM_SCHEDULE_BUCKET_V2_SIZE,
    claimScheduleBucketV2Decoder,
    ConditionType,
    OPTIONAL_I64_NONE,
} from './layout';
import type { ClaimScheduleBucketV2, GenesisCondition } from './types';

/** Whether account data is a `ClaimScheduleBucketV2`: its `Key` byte and at least the fixed size. */
export function isClaimScheduleBucketV2(data: ReadonlyUint8Array): boolean {
    return data.length >= CLAIM_SCHEDULE_BUCKET_V2_SIZE && data[0] === CLAIM_SCHEDULE_BUCKET_V2_KEY;
}

/** Decodes a `ClaimScheduleBucketV2`, or returns `undefined` when the data is some other account. */
export function decodeClaimScheduleBucketV2(data: ReadonlyUint8Array): ClaimScheduleBucketV2 | undefined {
    if (!isClaimScheduleBucketV2(data)) return undefined;

    const { bucket, claimSchedule, extensions, ...lock } = claimScheduleBucketV2Decoder.decode(data);
    return {
        allocation: bucket.baseTokenAllocation,
        amountClaimed: lock.amountClaimed,
        claimEndCondition: condition(lock.claimEndCondition),
        claimSchedule: {
            cliffAmountBps: claimSchedule.cliffAmountBps,
            cliffCondition: condition(claimSchedule.cliffCondition),
            duration: claimSchedule.duration,
            period: claimSchedule.period,
            startCondition: condition(claimSchedule.startCondition),
        },
        claimStartCondition: condition(lock.claimStartCondition),
        extensions: {
            cancelable: extensions.cancelable === 1,
            cancelableByRecipient: extensions.cancelableByRecipient === 1,
            pausable: extensions.pausable === 1,
            transferable: extensions.transferable === 1,
            transferableByRecipient: extensions.transferableByRecipient === 1,
        },
        failed: bucket.failed === 1,
        genesis: bucket.genesis,
        mint: bucket.baseMint,
        paused: lock.paused === 1,
        pausedAt: lock.pausedAt,
        recipient: lock.recipient,
        totalSecondsPaused: lock.totalSecondsPaused,
    };
}

function condition({
    conditionType,
    time,
    triggeredTimestamp,
}: {
    conditionType: number;
    time: bigint;
    triggeredTimestamp: bigint;
}): GenesisCondition {
    return {
        conditionType,
        time: conditionType === ConditionType.TimeAbsolute ? time : undefined,
        triggeredAt: triggeredTimestamp === OPTIONAL_I64_NONE ? undefined : triggeredTimestamp,
    };
}
