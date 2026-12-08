import getReadableTitleFromAddress, { type AddressPageMetadataProps } from '@utils/get-readable-title-from-address';
import type { Metadata } from 'next/types';

import { AddressTabContent } from '@/app/address/[address]/AddressTabContent';

import AddressLookupTableEntriesPageClient from './page-client';

type Props = Readonly<{
    params: Promise<{
        address: string;
    }>;
}>;

export async function generateMetadata(props: AddressPageMetadataProps): Promise<Metadata> {
    const { address } = await props.params;
    return {
        description: `Entries of the address lookup table at ${address} on Solana`,
        title: `Address Lookup Table Entries | ${await getReadableTitleFromAddress(props)} | Solana`,
    };
}

export default async function AddressLookupTableEntriesPage(props: Props) {
    const params = await props.params;
    return (
        <AddressTabContent>
            <AddressLookupTableEntriesPageClient params={params} />
        </AddressTabContent>
    );
}
