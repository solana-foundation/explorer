import type { AddressLookupTableState } from '@solana/web3.js';
import { BigIntFromString, NumberFromString } from '@validators/number';
import { PublicKeyFromString } from '@validators/pubkey';
import { array, enums, type Infer, number, optional, type } from 'superstruct';

export type AddressLookupTableAccountType = Infer<typeof AddressLookupTableAccountType>;
export const AddressLookupTableAccountType = enums(['uninitialized', 'lookupTable']);

export type AddressLookupTableAccountInfo = Infer<typeof AddressLookupTableAccountInfo>;
export const AddressLookupTableAccountInfo = type({
    addresses: array(PublicKeyFromString),
    authority: optional(PublicKeyFromString),
    deactivationSlot: BigIntFromString,
    lastExtendedSlot: NumberFromString,
    lastExtendedSlotStartIndex: number(),
});

export function toAddressLookupTableState({
    authority,
    ...state
}: AddressLookupTableAccountInfo): AddressLookupTableState {
    return { ...state, ...(authority !== undefined && { authority }) };
}

export type ParsedAddressLookupTableAccount = Infer<typeof ParsedAddressLookupTableAccount>;
export const ParsedAddressLookupTableAccount = type({
    info: AddressLookupTableAccountInfo,
    type: AddressLookupTableAccountType,
});
