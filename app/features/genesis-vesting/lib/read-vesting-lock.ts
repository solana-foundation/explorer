import type { Address } from '@solana/kit';

import type { GenesisCondition, VestingLockAccount } from './decode-vesting-lock';

export type VestingLockStatus =
    'not-started' | 'vesting' | 'paused' | 'fully-vested' | 'cancelled' | 'ended' | 'failed';

/** Amounts are raw base units; times are unix seconds. `undefined` time = waiting for a trigger such as graduation. */
export type VestingLock = {
    genesis: Address;
    mint: Address;
    recipient: Address;
    allocation: bigint;
    /** Released by the schedule so far, claimed or not. */
    vested: bigint;
    claimed: bigint;
    /** Vested but not claimed, once the claim window is open; 0 before. */
    claimableNow: bigint;
    /** Not vested yet: the non-circulating amount. */
    locked: bigint;
    status: VestingLockStatus;
    schedule: {
        /**
         * Wall-clock times. A pause delays every part of the schedule still ahead, so those are moved back by
         * the time paused (`moved` names them); parts already passed keep their configured time.
         */
        cliff: number | undefined;
        cliffBps: number;
        linearStart: number | undefined;
        linearEnd: number | undefined;
        moved: { cliff: boolean; linearStart: boolean; linearEnd: boolean };
        period: number;
        /** `always` = an `Always` condition: claims are open from the start. */
        claimOpens: number | 'always' | undefined;
        /** Includes a pause still running, so while paused the moved times are the earliest they can be. */
        secondsPaused: number;
    };
    nextUnlock: { time: number; amount: bigint } | undefined;
    policy: VestingLockAccount['extensions'];
};

/**
 * Evaluates the vesting state of a `ClaimScheduleBucketV2` at unix time `now`, the same way the Genesis program does
 * (`ClaimSchedule::mutate_claim_amount_at` and `ClaimScheduleBucketV2::effective_now`). The math is ported from
 * `readLock` in genesis-vesting-kit `examples/read_vesting_locks/kit.ts`; `decodeVestingLock` decodes the account
 * with the Genesis IDL.
 */
export function readVestingLock(account: VestingLockAccount, now: number): VestingLock {
    const { claimSchedule } = account;
    const allocation = account.allocation;
    const claimed = account.amountClaimed;
    const start = conditionTime(claimSchedule.startCondition);
    const duration = claimSchedule.duration;
    // The program rejects a zero period; the floor keeps a malformed account from throwing on division.
    const period = claimSchedule.period > 0n ? claimSchedule.period : 1n;
    const cliffTime = conditionTime(claimSchedule.cliffCondition);
    const cliff = (allocation * BigInt(claimSchedule.cliffAmountBps)) / 10_000n;
    const endedAt = conditionTime(account.claimEndCondition);
    const totalPaused = Number(account.totalSecondsPaused);

    // Pause-adjusted clock, frozen at the end condition once cancelled or completed.
    const raw = endedAt ?? now;
    const pausedFor = account.paused ? Math.max(0, raw - Number(account.pausedAt)) : 0;
    const t = raw - totalPaused - pausedFor;

    const vestedAt = (at: number) => {
        let vested = cliffTime !== undefined && at >= cliffTime ? cliff : 0n;
        if (start !== undefined) {
            if (at >= start + Number(duration)) {
                vested += allocation - cliff;
            } else if (at >= start) {
                const elapsed = (BigInt(at - start) / period) * period;
                // Round up (div_ceil), as the program does, so claims match to the base unit.
                vested += ((allocation - cliff) * elapsed + duration - 1n) / duration;
            }
        }
        return vested;
    };

    const vested = account.failed ? claimed : vestedAt(t);
    const linearEnd = start === undefined ? undefined : start + Number(duration);
    const endedShort = endedAt !== undefined && vested < allocation;
    const ended = account.failed || endedShort;

    // A time still ahead on the pause-adjusted clock happens that much later on the wall clock. Once the
    // schedule has ended nothing is ahead; a time already passed happened at an unknown point between its
    // configured time and that plus the pauses, so it keeps the configured time.
    const pauseShift = totalPaused + pausedFor;
    const isMoved = (at: number | undefined) =>
        at !== undefined && pauseShift > 0 && endedAt === undefined && !account.failed && at > t;
    const toWallClock = (at: number | undefined) => (at !== undefined && isMoved(at) ? at + pauseShift : at);
    const locked = ended ? 0n : allocation - vested;
    const claimOpens =
        account.claimStartCondition.kind === 'Always' ? 'always' : conditionTime(account.claimStartCondition);
    const claimWindowOpen = claimOpens === 'always' || (claimOpens !== undefined && now >= claimOpens);

    return {
        allocation,
        // Clamped because the program, not this reader, is the authority on what was claimed: a schedule
        // read slightly differently must not show a negative amount.
        claimableNow: claimWindowOpen && vested > claimed ? vested - claimed : 0n,
        claimed,
        genesis: account.genesis,
        locked,
        mint: account.mint,
        nextUnlock:
            ended || account.paused || locked === 0n
                ? undefined
                : nextUnlock({ cliffTime, duration, period, start, t, totalPaused, vested, vestedAt }),
        policy: account.extensions,
        recipient: account.recipient,
        schedule: {
            claimOpens,
            cliff: toWallClock(cliffTime),
            cliffBps: claimSchedule.cliffAmountBps,
            linearEnd: toWallClock(linearEnd),
            linearStart: toWallClock(start),
            moved: { cliff: isMoved(cliffTime), linearEnd: isMoved(linearEnd), linearStart: isMoved(start) },
            period: Number(period),
            secondsPaused: pauseShift,
        },
        status: lockStatus({
            endedShort,
            failed: account.failed,
            linearEnd,
            locked,
            paused: account.paused,
            t,
            vested,
        }),
        vested,
    };
}

function lockStatus({
    endedShort,
    failed,
    linearEnd,
    locked,
    paused,
    t,
    vested,
}: {
    endedShort: boolean;
    failed: boolean;
    linearEnd: number | undefined;
    locked: bigint;
    paused: boolean;
    t: number;
    vested: bigint;
}): VestingLockStatus {
    if (failed) return 'failed';
    if (endedShort) {
        // The program also ends a schedule itself when a claim lands after the linear end; a cliff still ahead
        // at that point never vests. Only an end before the linear end is certainly a cancel.
        return linearEnd === undefined || t < linearEnd ? 'cancelled' : 'ended';
    }
    if (paused) return 'paused';
    if (locked === 0n) return 'fully-vested';
    if (vested === 0n) return 'not-started';
    return 'vesting';
}

/**
 * When a condition fired, or `undefined` while it waits for a trigger. The program stamps `triggered_timestamp`
 * only when a transaction touches the lock, so a TimeAbsolute condition in the past can still read "not
 * triggered"; its configured time is authoritative.
 */
function conditionTime({ time, triggeredAt }: GenesisCondition): number | undefined {
    const at = triggeredAt ?? time;
    return at === undefined ? undefined : Number(at);
}

function nextUnlock({
    cliffTime,
    duration,
    period,
    start,
    t,
    totalPaused,
    vested,
    vestedAt,
}: {
    cliffTime: number | undefined;
    duration: bigint;
    period: bigint;
    start: number | undefined;
    t: number;
    totalPaused: number;
    vested: bigint;
    vestedAt: (at: number) => bigint;
}): VestingLock['nextUnlock'] {
    const candidates = [cliffTime ?? Infinity];
    if (start !== undefined) {
        const step = Number(period);
        const end = start + Number(duration);
        const stepsTaken = t < start ? 0 : Math.floor((t - start) / step);
        candidates.push(Math.min(start + (stepsTaken + 1) * step, end));
    }
    const next = Math.min(...candidates.filter(candidate => candidate > t));
    if (!Number.isFinite(next)) return undefined;
    // `next` is on the pause-adjusted clock; adding the paused time moves it back to wall-clock time.
    return { amount: vestedAt(next) - vested, time: next + totalPaused };
}
