'use client';

import { ConcurrentMerkleTreeCard } from '@components/account/ConcurrentMerkleTreeCard';
import { ParsedAccountRenderer } from '@components/account/ParsedAccountRenderer';
import {
    ACCOUNT_COMPRESSION_PROGRAM_ADDRESS,
    decodeConcurrentMerkleTreeAccount,
} from '@explorer/decoder-account-compression';
import React from 'react';

type Props = Readonly<{
    params: {
        address: string;
    };
}>;

function ConcurrentMerkleTreeCardRenderer({
    account,
    onNotFound,
}: React.ComponentProps<React.ComponentProps<typeof ParsedAccountRenderer>['renderComponent']>) {
    const rawData = account?.data?.raw;
    if (!rawData || account.owner.toBase58() !== ACCOUNT_COMPRESSION_PROGRAM_ADDRESS) {
        return onNotFound();
    }
    return <ConcurrentMerkleTreeCard tree={decodeConcurrentMerkleTreeAccount(rawData)} />;
}

export default function MetaplexNFTMetadataPageClient({ params: { address } }: Props) {
    return <ParsedAccountRenderer address={address} renderComponent={ConcurrentMerkleTreeCardRenderer} />;
}
