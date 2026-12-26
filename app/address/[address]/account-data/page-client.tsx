'use client';

import { isPmpAccount } from '@entities/pmp-account';
import { PmpAccountCard } from '@features/decode-account-pmp';
import { CodamaAccountCard } from '@features/decode-account-with-idl';
import React from 'react';

import { ParsedAccountRenderer } from '@/app/components/account/ParsedAccountRenderer';

type Props = Readonly<{
    params: {
        address: string;
    };
}>;

function AccountDataCardRenderer({
    account,
    onNotFound,
}: React.ComponentProps<React.ComponentProps<typeof ParsedAccountRenderer>['renderComponent']>) {
    if (!account) {
        return onNotFound();
    }

    return isPmpAccount(account) ? <PmpAccountCard account={account} /> : <CodamaAccountCard account={account} />;
}

export default function AccountDataPageClient({ params: { address } }: Props) {
    return <ParsedAccountRenderer address={address} renderComponent={AccountDataCardRenderer} />;
}
