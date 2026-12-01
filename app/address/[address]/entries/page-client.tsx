'use client';

import { LookupTableEntriesCard } from '@components/account/address-lookup-table/LookupTableEntriesCard';
import { isAddressLookupTableAccount } from '@components/account/address-lookup-table/types';
import { ParsedAccountRenderer } from '@components/account/ParsedAccountRenderer';
import { ADDRESS_LOOKUP_TABLE_PROGRAM_LABEL, isParsedAccountProgram } from '@explorer/parsers';
import type { Address } from '@solana/kit';
import React from 'react';

type Props = Readonly<{
    params: {
        address: string;
    };
}>;

function AddressLookupTableEntriesRenderer({
    account,
    onNotFound,
}: React.ComponentProps<React.ComponentProps<typeof ParsedAccountRenderer>['renderComponent']>) {
    const parsedData = account?.data.parsed;
    const rawData = account?.data.raw;
    if (
        isParsedAccountProgram(parsedData, ADDRESS_LOOKUP_TABLE_PROGRAM_LABEL) &&
        parsedData.parsed.type === 'lookupTable'
    ) {
        return <LookupTableEntriesCard parsedLookupTable={parsedData.parsed.info} />;
    } else if (rawData && isAddressLookupTableAccount(account.owner.toBase58() as Address, rawData)) {
        return <LookupTableEntriesCard lookupTableAccountData={rawData} />;
    } else {
        return onNotFound();
    }
}

export default function AddressLookupTableEntriesPageClient({ params: { address } }: Props) {
    return <ParsedAccountRenderer address={address} renderComponent={AddressLookupTableEntriesRenderer} />;
}
