import type { Address } from '@solana/kit';

/** A Genesis condition: when a schedule step starts, or when claims open or end. */
export type GenesisCondition = {
    /** `ConditionType` in `layout.ts`. */
    conditionType: number;
    /** The configured unix time of a `TimeAbsolute` condition; `undefined` for every other type. */
    time: bigint | undefined;
    /** The unix time the program stamped when the condition fired; `undefined` until then. */
    triggeredAt: bigint | undefined;
};

/** A `ClaimScheduleBucketV2`: one vesting lock. Amounts are raw base units; times are unix seconds. */
export type ClaimScheduleBucketV2 = {
    genesis: Address;
    mint: Address;
    recipient: Address;
    allocation: bigint;
    amountClaimed: bigint;
    failed: boolean;
    claimSchedule: {
        startCondition: GenesisCondition;
        duration: bigint;
        period: bigint;
        cliffCondition: GenesisCondition;
        cliffAmountBps: number;
    };
    claimStartCondition: GenesisCondition;
    claimEndCondition: GenesisCondition;
    paused: boolean;
    pausedAt: bigint;
    totalSecondsPaused: bigint;
    extensions: {
        pausable: boolean;
        cancelable: boolean;
        cancelableByRecipient: boolean;
        transferable: boolean;
        transferableByRecipient: boolean;
    };
};
