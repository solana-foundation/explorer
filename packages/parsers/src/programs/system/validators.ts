import type { Address } from '@solana/kit';
import { AddressFromString } from '../../address.js';
import { never, number, optional, string, type Struct, type, union } from 'superstruct';

// Superstruct's `Describe` expects `Struct<Address, Address>` for an `Address` field, but `define`
// builds `Struct<Address, null>`.
type FieldStructs<T> = { [K in keyof T]: Struct<T[K], null> };

export type CreateAccountInfo = {
    lamports: number;
    newAccount: Address;
    owner: Address;
    source: Address;
    space: number;
};
export const CreateAccountInfo: Struct<CreateAccountInfo, FieldStructs<CreateAccountInfo>> = type({
    lamports: number(),
    newAccount: AddressFromString,
    owner: AddressFromString,
    source: AddressFromString,
    space: number(),
});

export type AssignInfo = {
    account: Address;
    owner: Address;
};
export const AssignInfo: Struct<AssignInfo, FieldStructs<AssignInfo>> = type({
    account: AddressFromString,
    owner: AddressFromString,
});

export type TransferInfo = {
    destination: Address;
    lamports: number;
    source: Address;
};
export const TransferInfo: Struct<TransferInfo, FieldStructs<TransferInfo>> = type({
    destination: AddressFromString,
    lamports: number(),
    source: AddressFromString,
});

export type CreateAccountWithSeedInfo = {
    base: Address;
    lamports: number;
    newAccount: Address;
    owner: Address;
    seed: string;
    source: Address;
    space: number;
};
export const CreateAccountWithSeedInfo: Struct<
    CreateAccountWithSeedInfo,
    FieldStructs<CreateAccountWithSeedInfo>
> = type({
    base: AddressFromString,
    lamports: number(),
    newAccount: AddressFromString,
    owner: AddressFromString,
    seed: string(),
    source: AddressFromString,
    space: number(),
});

// The RPC sends `source` and `lamports` only when the instruction moves lamports.
export type CreateAccountAllowPrefundInfo =
    | CreateAccountInfo
    | { lamports?: undefined; newAccount: Address; owner: Address; source?: undefined; space: number };
export const CreateAccountAllowPrefundInfo: Struct<CreateAccountAllowPrefundInfo, null> = union([
    CreateAccountInfo,
    type({
        lamports: optional(never()),
        newAccount: AddressFromString,
        owner: AddressFromString,
        source: optional(never()),
        space: number(),
    }),
]);

export type AdvanceNonceInfo = {
    nonceAccount: Address;
    nonceAuthority: Address;
};
export const AdvanceNonceInfo: Struct<AdvanceNonceInfo, FieldStructs<AdvanceNonceInfo>> = type({
    nonceAccount: AddressFromString,
    nonceAuthority: AddressFromString,
});

export type WithdrawNonceInfo = {
    destination: Address;
    lamports: number;
    nonceAccount: Address;
    nonceAuthority: Address;
};
export const WithdrawNonceInfo: Struct<WithdrawNonceInfo, FieldStructs<WithdrawNonceInfo>> = type({
    destination: AddressFromString,
    lamports: number(),
    nonceAccount: AddressFromString,
    nonceAuthority: AddressFromString,
});

export type InitializeNonceInfo = {
    nonceAccount: Address;
    nonceAuthority: Address;
};
export const InitializeNonceInfo: Struct<InitializeNonceInfo, FieldStructs<InitializeNonceInfo>> = type({
    nonceAccount: AddressFromString,
    nonceAuthority: AddressFromString,
});

export type AuthorizeNonceInfo = {
    newAuthorized: Address;
    nonceAccount: Address;
    nonceAuthority: Address;
};
export const AuthorizeNonceInfo: Struct<AuthorizeNonceInfo, FieldStructs<AuthorizeNonceInfo>> = type({
    newAuthorized: AddressFromString,
    nonceAccount: AddressFromString,
    nonceAuthority: AddressFromString,
});

export type AllocateInfo = {
    account: Address;
    space: number;
};
export const AllocateInfo: Struct<AllocateInfo, FieldStructs<AllocateInfo>> = type({
    account: AddressFromString,
    space: number(),
});

export type AllocateWithSeedInfo = {
    account: Address;
    base: Address;
    owner: Address;
    seed: string;
    space: number;
};
export const AllocateWithSeedInfo: Struct<AllocateWithSeedInfo, FieldStructs<AllocateWithSeedInfo>> = type({
    account: AddressFromString,
    base: AddressFromString,
    owner: AddressFromString,
    seed: string(),
    space: number(),
});

export type AssignWithSeedInfo = {
    account: Address;
    base: Address;
    owner: Address;
    seed: string;
};
export const AssignWithSeedInfo: Struct<AssignWithSeedInfo, FieldStructs<AssignWithSeedInfo>> = type({
    account: AddressFromString,
    base: AddressFromString,
    owner: AddressFromString,
    seed: string(),
});

export type TransferWithSeedInfo = {
    destination: Address;
    lamports: number;
    source: Address;
    sourceBase: Address;
    sourceOwner: Address;
    sourceSeed: string;
};
export const TransferWithSeedInfo: Struct<TransferWithSeedInfo, FieldStructs<TransferWithSeedInfo>> = type({
    destination: AddressFromString,
    lamports: number(),
    source: AddressFromString,
    sourceBase: AddressFromString,
    sourceOwner: AddressFromString,
    sourceSeed: string(),
});

export type UpgradeNonceInfo = {
    nonceAccount: Address;
};
export const UpgradeNonceInfo: Struct<UpgradeNonceInfo, FieldStructs<UpgradeNonceInfo>> = type({
    nonceAccount: AddressFromString,
});
