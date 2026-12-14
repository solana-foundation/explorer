import {
    AddressLookupTableAccount,
    type CompiledInnerInstruction,
    type TransactionInstruction,
    TransactionMessage,
    type VersionedMessage,
} from '@solana/web3.js';
import { useMemo } from 'react';

import { resolveInnerInstructions } from '@/app/entities/transaction-data';
import { useAddressLookupTables } from '@/app/providers/accounts';
import { FetchStatus } from '@/app/providers/cache';
import { Logger } from '@/app/shared/lib/logger';

type DecodedMessage = {
    instructions: TransactionInstruction[];
    innerIxByIndex: Map<number, (TransactionInstruction | undefined)[]> | undefined;
};

export type DecodedMessageResult =
    | { status: 'loading' }
    | { status: 'failed'; failedLookupKey: string }
    | { status: 'failed'; decodeError: string }
    | { status: 'ready'; decoded: DecodedMessage };

export function useDecodedMessage(
    message: VersionedMessage,
    compiledInnerInstructions?: CompiledInnerInstruction[],
): DecodedMessageResult {
    const lookupKeys = message.addressTableLookups.map(lookup => lookup.accountKey.toString());
    const hydratedTables = useAddressLookupTables(lookupKeys);

    const failedLookupKey = lookupKeys.find((_, index) => isFailedLookupTable(hydratedTables.at(index)));
    const lookupTables = hydratedTables.flatMap(table =>
        table?.[0] instanceof AddressLookupTableAccount ? [table[0]] : [],
    );
    const allLookupsResolved = lookupTables.length === hydratedTables.length;

    // `useAddressLookupTables` returns a new array on each render, so the memo below depends on
    // `lookupTablesKey` instead of `lookupTables`.
    // A table only gains addresses, so `lastExtendedSlot` and the address count identify its contents.
    const lookupTablesKey = lookupTables
        .map(table => `${table.key.toBase58()}:${table.state.lastExtendedSlot}:${table.state.addresses.length}`)
        .join('|');

    const decoded = useMemo(() => {
        if (!allLookupsResolved) return undefined;
        const addressLookupTableAccounts = lookupTables;
        // web3.js deserializes a message whose header `decompile` rejects, so pasted input can fail here.
        try {
            const innerIxByIndex = compiledInnerInstructions
                ? resolveInnerInstructions(
                      compiledInnerInstructions,
                      message.getAccountKeys({ addressLookupTableAccounts }),
                      message,
                  )
                : undefined;
            const instructions = TransactionMessage.decompile(message, { addressLookupTableAccounts }).instructions;
            return { innerIxByIndex, instructions };
        } catch (cause) {
            Logger.warn('[inspector] Failed to decode instructions', { cause });
            return { error: cause instanceof Error ? cause.message : String(cause) };
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `lookupTablesKey` replaces `lookupTables`, which is a new array every render
    }, [allLookupsResolved, compiledInnerInstructions, lookupTablesKey, message]);

    return useMemo((): DecodedMessageResult => {
        if (failedLookupKey !== undefined) return { failedLookupKey, status: 'failed' };
        if (!decoded) return { status: 'loading' };
        if ('error' in decoded) return { decodeError: decoded.error, status: 'failed' };
        return { decoded, status: 'ready' };
    }, [decoded, failedLookupKey]);
}

// A settled entry that is not a table (a not-found or invalid sentinel, or no data) leaves the message undecoded.
// It counts as failed, so the page shows an error card and not a loading card.
function isFailedLookupTable(entry: ReturnType<typeof useAddressLookupTables>[number]): boolean {
    if (!entry) return false;
    const [table, status] = entry;
    if (status === FetchStatus.FetchFailed) return true;
    if (status === FetchStatus.Fetching) return false;
    return !(table instanceof AddressLookupTableAccount);
}
