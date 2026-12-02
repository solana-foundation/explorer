import {
    fixDecoderSize,
    getAddressDecoder,
    getBytesDecoder,
    getI64Decoder,
    getStructDecoder,
    getU8Decoder,
    getU16Decoder,
    getU32Decoder,
    getU64Decoder,
} from '@solana/kit';

// The account layout, field by field, is in the public genesis-vesting-kit (the Genesis program source is private):
// https://github.com/metaplex-foundation/genesis-vesting-kit/blob/main/docs/integration-guide.md#2-claimschedulebucketv2-layout
// Field names follow the Rust struct `ClaimScheduleBucketV2` of `release/genesis@0.39.0`.

/** First byte of a `ClaimScheduleBucketV2` account (the Genesis `Key` enum). */
export const CLAIM_SCHEDULE_BUCKET_V2_KEY = 29;

/** Fixed part of a `ClaimScheduleBucketV2`; trailing 40-byte end behaviors make accounts longer. */
export const CLAIM_SCHEDULE_BUCKET_V2_SIZE = 944;

/** Byte offset of `bucket.base_mint`, for the RPC `memcmp` filter that finds every lock of a mint. */
export const CLAIM_SCHEDULE_BUCKET_V2_MINT_OFFSET = 80;

/** `ConditionTypes` in the program. */
export const ConditionType = {
    Always: 5,
    Never: 4,
    TimeAbsolute: 1,
    TimeRelative: 2,
    Triggered: 3,
    TriggeredWithExpiry: 6,
    Uninitialized: 0,
} as const;

/** `OptionalI64`: `i64::MAX` stands for `None`. */
export const OPTIONAL_I64_NONE = 0x7fff_ffff_ffff_ffffn;

const bool = getU8Decoder;
const padding = (size: number) => fixDecoderSize(getBytesDecoder(), size);

// A condition is a 64-byte union keyed by its first byte. Only `TimeAbsolute` is read for its own data, a
// configured `time` at +48; the other variants use those bytes differently.
const conditionDecoder = getStructDecoder([
    ['conditionType', getU8Decoder()],
    ['_body', padding(47)],
    ['time', getI64Decoder()],
    ['triggeredTimestamp', getI64Decoder()],
]);

const bucketBaseDecoder = getStructDecoder([
    ['bump', getU8Decoder()],
    ['bucketIndex', getU8Decoder()],
    ['feeType', getU8Decoder()],
    ['_padding', padding(5)],
    ['genesis', getAddressDecoder()],
    ['baseTokenAllocation', getU64Decoder()],
    ['baseTokenBalance', getU64Decoder()],
    ['quoteTokenBalance', getU64Decoder()],
    ['fee', getU64Decoder()],
    ['baseMint', getAddressDecoder()],
    ['quoteMint', getAddressDecoder()],
    ['failed', bool()],
    ['_failedPadding', padding(7)],
    ['_reserved', padding(56)],
]);

const claimScheduleDecoder = getStructDecoder([
    ['startCondition', conditionDecoder],
    ['duration', getU64Decoder()],
    ['period', getU64Decoder()],
    ['cliffCondition', conditionDecoder],
    ['cliffAmountBps', getU16Decoder()],
    ['_reserved', padding(126)],
]);

const extensionsDecoder = getStructDecoder([
    ['pausable', bool()],
    ['cancelable', bool()],
    ['cancelableByRecipient', bool()],
    ['transferable', bool()],
    ['transferableByRecipient', bool()],
    ['_reserved', padding(3)],
    ['backendSigner', getAddressDecoder()],
    ['_padding', padding(128)],
]);

/** Decodes the fixed 944-byte part; the end behaviors that may follow are not read. */
export const claimScheduleBucketV2Decoder = getStructDecoder([
    ['key', getU8Decoder()],
    ['_padding', padding(7)],
    ['bucket', bucketBaseDecoder],
    ['recipient', getAddressDecoder()],
    ['amountClaimed', getU64Decoder()],
    ['claimSchedule', claimScheduleDecoder],
    ['claimStartCondition', conditionDecoder],
    ['claimEndCondition', conditionDecoder],
    ['paused', bool()],
    ['_pausePadding', padding(7)],
    ['pausedAt', getI64Decoder()],
    ['totalSecondsPaused', getI64Decoder()],
    ['_reserved', padding(96)],
    ['extensions', extensionsDecoder],
    ['_behaviorPadding', padding(4)],
    ['behaviorCount', getU32Decoder()],
]);
