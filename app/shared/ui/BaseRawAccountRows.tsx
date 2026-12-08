import { Address } from '@components/common/Address';
import { SolBalance } from '@components/common/SolBalance';
import { RawDataField } from '@components/shared/RawDataField';
import type { Account } from '@providers/accounts';

import { type KeyValueRowInput, KeyValueRows } from '@/app/shared/ui/key-value';

export type BaseRawAccountRowsProps = {
    account: Account;
    rawData?: Uint8Array | undefined;
    isLoading: boolean;
};

export function BaseRawAccountRows({ account, rawData, isLoading }: BaseRawAccountRowsProps) {
    const rows: KeyValueRowInput[] = [
        { label: 'Address', value: <Address pubkey={account.pubkey} raw /> },
        { label: 'Balance (SOL)', value: <SolBalance lamports={account.lamports} /> },
        { label: 'Assigned Program Id', value: <Address pubkey={account.owner} link /> },
        account.space !== undefined && {
            label: 'Allocated Data Size',
            value: `${account.space} byte(s)`,
        },
        { label: 'Executable', value: account.executable ? 'Yes' : 'No' },
        {
            className: 'flex-col items-stretch !gap-1.5 lg:flex-row lg:items-baseline lg:!gap-dk-4',
            label: 'Raw Data',
            value: <RawDataField data={rawData} filename={account.pubkey.toBase58()} loading={isLoading} />,
        },
    ];

    return <KeyValueRows rows={rows} />;
}
