import { ErrorCard } from '@components/common/ErrorCard';
import { LoadingCard } from '@components/common/LoadingCard';
import { BorshAccountsCoder, type Idl } from '@coral-xyz/anchor';
import type { IdlTypeDef } from '@coral-xyz/anchor/dist/cjs/idl';
import {
    getAnchorIdls,
    getAnchorIdlsWithAccounts,
    getCodamaIdlsWithAccounts,
    useAnchorProgram,
    useProgramIdls,
} from '@entities/idl';
import { ArgRows } from '@entities/instruction-card';
import type { Account } from '@providers/accounts';
import { useCluster } from '@providers/cluster';
import { anchorAccountArgs, getAnchorProgramName } from '@utils/anchor';
import { useMemo } from 'react';

import { equals, toBuffer } from '@/app/shared/lib/bytes';
import { Logger } from '@/app/shared/lib/logger';
import { Card, CardHeader, CardTitle } from '@/app/shared/ui/Card';
import { BaseTable } from '@/app/shared/ui/Table';

import { CodamaAccountCard } from './CodamaAccountCard';

export function AnchorAccountCard({ account }: { account: Account }) {
    const { lamports } = account;
    const { url, cluster } = useCluster();
    const { idls } = useProgramIdls(account.owner.toString(), url, cluster);
    const { program: anchorProgram } = useAnchorProgram({
        cluster,
        programAddress: account.owner.toString(),
        select: getAnchorIdlsWithAccounts,
        url,
    });
    const rawData = account.data.raw;
    const idl: Idl | undefined = anchorProgram?.idl;
    const programName = getAnchorProgramName(anchorProgram) || 'Unknown Program';

    const { decodedAccountData, accountDef } = useMemo(() => {
        let decodedAccountData: any | null = null;
        let accountDef: IdlTypeDef | undefined = undefined;
        if (idl && rawData) {
            try {
                const coder = new BorshAccountsCoder(idl);
                const account = idl.accounts?.find((accountType: any) =>
                    equals(rawData.slice(0, 8), coder.accountDiscriminator(accountType.name)),
                );
                if (account) {
                    accountDef = idl.types?.find((type: any) => type.name === account.name);
                    try {
                        decodedAccountData = coder.decode(account.name, toBuffer(rawData));
                    } catch (err) {
                        Logger.debug('[components:anchor-account] Failed to decode account data', { error: err });
                    }
                }
            } catch (err) {
                Logger.debug('[components:anchor-account] Failed to build accounts coder', { error: err });
            }
        }

        return {
            accountDef,
            decodedAccountData,
        };
    }, [idl, rawData]);

    const codamaIdls = useMemo(() => (idls ? getCodamaIdlsWithAccounts(idls) : []), [idls]);

    if (lamports === undefined) return null;
    if (!idls) return <LoadingCard message="Loading program IDL" />;

    if (!idl || !decodedAccountData || !accountDef) {
        // Anchor decode missed; try the remaining sources (e.g. legacy IDLs converted to Codama) before erroring.
        if (codamaIdls.length > 0) return <CodamaAccountCard account={account} idls={codamaIdls} />;
        if (getAnchorIdls(idls).length === 0) return <ErrorCard text="No Anchor IDL found" />;
        return <ErrorCard text="Failed to decode account data according to the public Anchor interface" />;
    }

    return (
        <div>
            <Card ui="dashkit">
                <CardHeader ui="dashkit" density="compact">
                    <CardTitle as="h3" ui="dashkit">
                        {programName}: {accountDef.name.charAt(0).toUpperCase() + accountDef.name.slice(1)}
                    </CardTitle>
                </CardHeader>
                <BaseTable ui="dashkit" variant="card" density="even" labels="muted" nowrap>
                    <BaseTable.Head>
                        <BaseTable.Row>
                            <BaseTable.HeaderCell className="w-px">Field</BaseTable.HeaderCell>
                            {/* Below md each row shows its type under the field name, so the Type column collapses. */}
                            <BaseTable.HeaderCell className="w-px max-md:!p-0">
                                <span className="max-md:hidden">Type</span>
                            </BaseTable.HeaderCell>
                            <BaseTable.HeaderCell className="w-px">Value</BaseTable.HeaderCell>
                        </BaseTable.Row>
                    </BaseTable.Head>
                    <BaseTable.Body>
                        <ArgRows args={anchorAccountArgs(decodedAccountData, accountDef as IdlTypeDef, idl)} />
                    </BaseTable.Body>
                </BaseTable>
            </Card>
        </div>
    );
}
