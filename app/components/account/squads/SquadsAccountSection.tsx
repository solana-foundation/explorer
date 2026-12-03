import { Address } from '@components/common/Address';
import { SolBalance } from '@components/common/SolBalance';
import { useSquadsMultisigAddresses } from '@entities/squads-multisig';
import type { SquadsAccountType } from '@explorer/decoder-squads/detection';
import { Account } from '@providers/accounts';
import Link from 'next/link';
import React from 'react';
import { Search } from 'react-feather';

import { Button } from '@/app/components/shared/ui/button';
import { type KeyValueRow, KeyValueRows } from '@/app/shared/ui/key-value';
import { OverviewCard } from '@/app/shared/ui/OverviewCard';
import { useClusterPath } from '@/app/utils/url';

export function SquadsAccountSection({ account, accountType }: { account: Account; accountType: SquadsAccountType }) {
    const inspectorPath = useClusterPath({
        additionalParams: new URLSearchParams({ squadsTx: account.pubkey.toBase58() }),
        pathname: '/tx/inspector',
    });
    const label = accountType === 'batch' ? 'Squads Batch' : 'Squads Vault Transaction';
    const multisigAddresses = useSquadsMultisigAddresses(account, accountType);

    const rows: KeyValueRow[] = [
        { label: 'Address', value: <Address pubkey={account.pubkey} raw /> },
        { label: 'Balance (SOL)', value: <SolBalance lamports={account.lamports} />, valueClassName: 'uppercase' },
        { label: 'Owner', value: <Address pubkey={account.owner} link /> },
        ...(multisigAddresses
            ? [
                  { label: 'Multisig Account', value: <Address pubkey={multisigAddresses.multisig} link /> },
                  { label: 'Multisig Vault', value: <Address pubkey={multisigAddresses.vault} link /> },
              ]
            : []),
    ];

    return (
        <OverviewCard
            title={label}
            actions={
                <Button ui="dashkit" variant="primary" size="sm" asChild>
                    <Link href={inspectorPath}>
                        <Search className="mr-1.5 align-text-top" size={13} />
                        Inspect
                    </Link>
                </Button>
            }
        >
            <KeyValueRows rows={rows} />
        </OverviewCard>
    );
}
