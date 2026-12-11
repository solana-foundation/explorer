import type { SolanaRpc } from '@entities/cluster/@x/transaction-data';
import type { AddressTableLookup } from '@explorer/parsers/transaction';
import { invariant } from '@shared/lib/invariant';
import { type Address, fetchEncodedAccounts } from '@solana/kit';
import { ADDRESS_LOOKUP_TABLE_PROGRAM_ADDRESS, decodeAddressLookupTable } from '@solana-program/address-lookup-table';

export type LoadedAddresses = { readonly: Address[]; writable: Address[] };

/**
 * Returns the addresses a v0 message loads from its lookup tables, in message order, the order Solana appends them.
 * Throws when a table is missing, is not a lookup table, or lacks an index the message reads.
 * A partial result would shift every later account.
 */
export async function resolveAddressLookupTables(
    rpc: SolanaRpc,
    lookups: readonly AddressTableLookup[],
): Promise<LoadedAddresses> {
    const loaded: LoadedAddresses = { readonly: [], writable: [] };
    if (lookups.length === 0) return loaded;

    const accounts = await fetchEncodedAccounts(
        rpc,
        lookups.map(lookup => lookup.accountKey),
        { commitment: 'confirmed' },
    );

    accounts.forEach((account, i) => {
        const lookup = lookups.at(i);
        invariant(lookup, 'Lookup table fetch returned more accounts than requested');
        const { accountKey, readonlyIndexes, writableIndexes } = lookup;
        if (!account.exists) {
            throw new Error(
                `Address lookup table ${accountKey} could not be loaded: the RPC returned no account ` +
                    `for it. The table may have been closed, or this RPC may not carry it.`,
            );
        }
        if (account.programAddress !== ADDRESS_LOOKUP_TABLE_PROGRAM_ADDRESS) {
            throw new Error(
                `Address lookup table ${accountKey} is not a lookup table: ` +
                    `the Address Lookup Table program does not own it.`,
            );
        }

        const { addresses } = decodeAddressLookupTable(account).data;
        const addressAt = (index: number): Address => {
            const loadedAddress = addresses.at(index);
            if (loadedAddress === undefined) {
                throw new Error(
                    `Address lookup table ${accountKey} has no address at index ${index}: ` +
                        `it holds ${addresses.length}.`,
                );
            }
            return loadedAddress;
        };

        loaded.writable.push(...writableIndexes.map(addressAt));
        loaded.readonly.push(...readonlyIndexes.map(addressAt));
    });

    return loaded;
}
