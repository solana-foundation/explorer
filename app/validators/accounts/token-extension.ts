import { BigIntFromUnsignedInteger } from '@validators/number';
import { PublicKeyFromString } from '@validators/pubkey';
import {
    any,
    array,
    boolean,
    define,
    enums,
    type Infer,
    nullable,
    number,
    optional,
    string,
    type,
    union,
} from 'superstruct';

const ExtensionType = enums([
    'transferFeeConfig',
    'transferFeeAmount',
    'mintCloseAuthority',
    'confidentialTransferMint',
    'confidentialTransferAccount',
    'defaultAccountState',
    'immutableOwner',
    'memoTransfer',
    'nonTransferable',
    'interestBearingConfig',
    'cpiGuard',
    'pausableAccount',
    'permanentDelegate',
    'nonTransferableAccount',
    'confidentialTransferFeeConfig',
    'confidentialTransferFeeAmount',
    'transferHook',
    'transferHookAccount',
    'metadataPointer',
    'tokenMetadata',
    'groupPointer',
    'groupMemberPointer',
    'tokenGroup',
    'tokenGroupMember',
    'confidentialMintBurn',
    'scaledUiAmountConfig',
    'pausableAccount',
    'pausableConfig',
    'permissionedBurnConfig',
    'unparseableExtension',
]);

declare const unknownExtensionName: unique symbol;
// The brand stops the union with ExtensionType from widening to string.
type UnknownExtensionName = string & { [unknownExtensionName]: true };
const UnknownExtensionName = define<UnknownExtensionName>('UnknownExtensionName', value => typeof value === 'string');

export type TokenExtension = Infer<typeof TokenExtension>;
export const TokenExtension = type({
    extension: union([ExtensionType, UnknownExtensionName]),
    state: any(),
});

// The transfer fee rows show every digit of these u64 amounts, and `Number` rounds a value above 2^53.
export const FEE_AMOUNT_KEYS: ReadonlySet<string> = new Set(['maximumFee', 'withheldAmount']);

const TransferFee = type({
    epoch: number(),
    maximumFee: BigIntFromUnsignedInteger,
    transferFeeBasisPoints: number(),
});

export const TransferFeeConfig = type({
    newerTransferFee: TransferFee,
    olderTransferFee: TransferFee,
    transferFeeConfigAuthority: nullable(PublicKeyFromString),
    withdrawWithheldAuthority: nullable(PublicKeyFromString),
    withheldAmount: BigIntFromUnsignedInteger,
});

export const TransferFeeAmount = type({
    withheldAmount: BigIntFromUnsignedInteger,
});

export const MintCloseAuthority = type({
    closeAuthority: nullable(PublicKeyFromString),
});

const AccountState = enums(['initialized', 'frozen']);
export const DefaultAccountState = type({
    accountState: AccountState,
});

export const MemoTransfer = type({
    requireIncomingTransferMemos: boolean(),
});

export const CpiGuard = type({
    lockCpi: boolean(),
});

export const PermanentDelegate = type({
    delegate: nullable(PublicKeyFromString),
});

export const InterestBearingConfig = type({
    currentRate: number(),
    initializationTimestamp: number(),
    lastUpdateTimestamp: number(),
    preUpdateAverageRate: number(),
    rateAuthority: nullable(PublicKeyFromString),
});

export const ConfidentialTransferMint = type({
    auditorElgamalPubkey: nullable(string()),
    authority: nullable(PublicKeyFromString),
    autoApproveNewAccounts: boolean(),
});

export const ConfidentialTransferFeeConfig = type({
    authority: nullable(PublicKeyFromString),
    harvestToMintEnabled: boolean(),
    withdrawWithheldAuthorityElgamalPubkey: nullable(string()),
    withheldAmount: string(),
});

export const ConfidentialTransferAccount = type({
    actualPendingBalanceCreditCounter: number(),
    allowConfidentialCredits: boolean(),
    allowNonConfidentialCredits: boolean(),
    approved: boolean(),
    availableBalance: string(),
    decryptableAvailableBalance: string(),
    elgamalPubkey: string(),
    expectedPendingBalanceCreditCounter: number(),
    maximumPendingBalanceCreditCounter: number(),
    pendingBalanceCreditCounter: number(),
    pendingBalanceHi: string(),
    pendingBalanceLo: string(),
});

export const ConfidentialTransferFeeAmount = type({
    withheldAmount: string(),
});

export const ConfidentialMintBurn = type({
    confidentialSupply: string(),
    decryptableSupply: string(),
    pendingBurn: optional(string()),
    supplyElgamalPubkey: string(),
});

export const MetadataPointer = type({
    authority: nullable(PublicKeyFromString),
    metadataAddress: nullable(PublicKeyFromString),
});

export const TokenMetadata = type({
    additionalMetadata: array(array(string())),
    mint: PublicKeyFromString,
    name: string(),
    symbol: string(),
    updateAuthority: nullable(PublicKeyFromString),
    uri: string(),
});

export const TransferHook = type({
    authority: nullable(PublicKeyFromString),
    programId: nullable(PublicKeyFromString),
});

export const TransferHookAccount = type({
    transferring: boolean(),
});

export const GroupPointer = type({
    authority: nullable(PublicKeyFromString),
    groupAddress: nullable(PublicKeyFromString),
});

export const GroupMemberPointer = type({
    authority: nullable(PublicKeyFromString),
    memberAddress: nullable(PublicKeyFromString),
});

export const TokenGroup = type({
    maxSize: number(),
    mint: PublicKeyFromString,
    size: number(),
    updateAuthority: nullable(PublicKeyFromString),
});

export const TokenGroupMember = type({
    group: PublicKeyFromString,
    memberNumber: number(),
    mint: PublicKeyFromString,
});

export const ScaledUiAmountConfig = type({
    authority: nullable(PublicKeyFromString),
    multiplier: string(),
    newMultiplier: string(),
    newMultiplierEffectiveTimestamp: number(),
});

export const PausableConfig = type({
    authority: nullable(PublicKeyFromString),
    paused: boolean(),
});

export const PermissionedBurnConfig = type({
    authority: nullable(PublicKeyFromString),
});
