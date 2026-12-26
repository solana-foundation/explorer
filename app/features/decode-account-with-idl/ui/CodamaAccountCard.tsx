'use client';

import { BaseAccountDataCard } from '@components/account/BaseAccountDataCard';
import { ErrorCard } from '@components/common/ErrorCard';
import { LoadingCard } from '@components/common/LoadingCard';
import { getCodamaIdlsWithAccounts, useProgramIdls } from '@entities/idl';
import type { Account } from '@providers/accounts';
import { useCluster } from '@providers/cluster';
import { capitalizeFirstLetter } from '@utils/index';
import { useMemo } from 'react';

import { decodeCodamaAccount } from '../lib/decode-codama-account';

export function CodamaAccountCard({ account }: { account: Account }) {
    const { url, cluster } = useCluster();
    const { idls } = useProgramIdls(account.owner.toBase58(), url, cluster);
    const idl = idls && getCodamaIdlsWithAccounts(idls).at(0);
    const decoded = useMemo(() => idl && decodeCodamaAccount(idl, account), [idl, account]);

    if (!idls) return <LoadingCard message="Loading program IDL" />;
    if (!idl) return <ErrorCard text="No Codama IDL with account types found" />;
    if (!decoded) return <ErrorCard text="Failed to decode account data according to the public Codama IDL" />;

    return (
        <BaseAccountDataCard
            title={`${capitalizeFirstLetter(decoded.programName)}: ${capitalizeFirstLetter(decoded.accountName)}`}
            args={decoded.args}
        />
    );
}
