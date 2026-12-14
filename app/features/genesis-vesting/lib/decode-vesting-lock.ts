import { parseAccountData } from '@codama/dynamic-parsers';
import { type Address, type ReadonlyUint8Array } from '@solana/kit';
import { isNode, type RootNode } from 'codama';

/** The Genesis IDL's name for a vesting lock account. */
export const VESTING_LOCK_ACCOUNT_NAME = 'claimScheduleBucketV2';

/** The variants of the IDL's `condition` enum, as the Codama parser names them. */
export type ConditionKind =
    'Always' | 'Never' | 'TimeAbsolute' | 'TimeRelative' | 'Triggered' | 'TriggeredWithExpiry' | 'Uninitialized';

/** A Genesis condition: when a schedule step starts, or when claims open or end. */
export type GenesisCondition = {
    kind: ConditionKind;
    /** The configured unix time of a `TimeAbsolute` condition; `undefined` for every other kind. */
    time: bigint | undefined;
    /** The unix time the program stamped when the condition fired; `undefined` until then. */
    triggeredAt: bigint | undefined;
};

/** The fields of a `ClaimScheduleBucketV2` the vesting view reads. Amounts are raw base units; times are unix seconds. */
export type VestingLockAccount = {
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

/**
 * Decodes a vesting lock with the Genesis IDL, or returns `undefined` when the data is some other Genesis account
 * or does not decode. The IDL identifies the account by its `key` discriminator, so nothing here knows the layout.
 */
export function decodeVestingLock(idl: RootNode, data: ReadonlyUint8Array): VestingLockAccount | undefined {
    let parsed: ReturnType<typeof parseAccountData>;
    try {
        parsed = parseAccountData(idl, Uint8Array.from(data));
    } catch {
        // Identified as an account the bytes do not fit, such as truncated data.
        return undefined;
    }
    if (!parsed) return undefined;
    const node = parsed.path.at(-1);
    if (!node || !isNode(node, 'accountNode') || node.name !== VESTING_LOCK_ACCOUNT_NAME) return undefined;

    const lock = parsed.data as DecodedLock;
    if (lock.bucket.baseMint.__option === 'None') return undefined;
    return {
        allocation: lock.bucket.baseTokenAllocation,
        amountClaimed: lock.amountClaimed,
        claimEndCondition: condition(lock.claimEndCondition),
        claimSchedule: {
            cliffAmountBps: lock.claimSchedule.cliffAmountBps,
            cliffCondition: condition(lock.claimSchedule.cliffCondition),
            duration: lock.claimSchedule.duration,
            period: lock.claimSchedule.period,
            startCondition: condition(lock.claimSchedule.startCondition),
        },
        claimStartCondition: condition(lock.claimStartCondition),
        extensions: {
            cancelable: lock.extensions.cancelable,
            cancelableByRecipient: lock.extensions.cancelableByRecipient,
            pausable: lock.extensions.pausable,
            transferable: lock.extensions.transferable,
            transferableByRecipient: lock.extensions.transferableByRecipient,
        },
        failed: lock.bucket.failed,
        genesis: lock.bucket.genesis,
        mint: lock.bucket.baseMint.value,
        paused: lock.paused,
        pausedAt: lock.pausedAt,
        recipient: lock.recipient,
        totalSecondsPaused: lock.totalSecondsPaused,
    };
}

type Option<T> = { __option: 'Some'; value: T } | { __option: 'None' };

type DecodedCondition = { __kind: ConditionKind; time?: bigint; triggeredTimestamp: Option<bigint> };

/** The part of the parser's output this file reads; field names are the IDL's. */
type DecodedLock = {
    bucket: { genesis: Address; baseTokenAllocation: bigint; baseMint: Option<Address>; failed: boolean };
    recipient: Address;
    amountClaimed: bigint;
    claimSchedule: {
        startCondition: DecodedCondition;
        duration: bigint;
        period: bigint;
        cliffCondition: DecodedCondition;
        cliffAmountBps: number;
    };
    claimStartCondition: DecodedCondition;
    claimEndCondition: DecodedCondition;
    paused: boolean;
    pausedAt: bigint;
    totalSecondsPaused: bigint;
    extensions: VestingLockAccount['extensions'];
};

function condition({ __kind, time, triggeredTimestamp }: DecodedCondition): GenesisCondition {
    return {
        kind: __kind,
        // Other kinds carry other data in these bytes; only TimeAbsolute has a configured time.
        time: __kind === 'TimeAbsolute' ? time : undefined,
        triggeredAt: triggeredTimestamp.__option === 'Some' ? triggeredTimestamp.value : undefined,
    };
}
