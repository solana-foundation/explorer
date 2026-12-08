import { ErrorCard } from '@components/common/ErrorCard';
import { getAnchorAccountIdls, useAnchorProgram } from '@entities/idl';
import { type MinimalMultisigInfo, useSquadsMultisig, useSquadsMultisigLookup } from '@entities/squads-multisig';
import { SQUADS_PROGRAM_ADDRESS } from '@explorer/decoder-squads/program-ids';
import type { SquadsVault } from '@explorer/decoder-squads/vault-check';
import { getOwn } from '@shared/lib/object';
import { toKitAddress } from '@shared/lib/web3js-compat';
import type { PublicKey } from '@solana/web3.js';
import { Suspense } from 'react';

import { Skeleton } from '@/app/components/shared/ui/skeleton';
import type { UpgradeableLoaderAccountData } from '@/app/providers/accounts';
import { useCluster } from '@/app/providers/cluster';
import { KeyValueRows } from '@/app/shared/ui/key-value';
import { OverviewCard } from '@/app/shared/ui/OverviewCard';

import { Address } from '../common/Address';
import { LoadingCard } from '../common/LoadingCard';

export function ProgramMultisigCard({ data }: { data: UpgradeableLoaderAccountData }) {
    return (
        <Suspense fallback={<LoadingCard message="Loading multisig information" />}>
            <ProgramMultisigCardInner programAuthority={data.programData?.authority} />
        </Suspense>
    );
}

function ProgramMultisigCardInner({ programAuthority }: { programAuthority: PublicKey | null | undefined }) {
    const { cluster } = useCluster();
    const { data: vault } = useSquadsMultisigLookup(
        programAuthority ? toKitAddress(programAuthority) : undefined,
        cluster,
    );
    if (!vault || !programAuthority) {
        return <ErrorCard text="Squads multisig information is not available for this upgrade authority" />;
    }
    return <SquadsMultisigDetails programAuthority={programAuthority} vault={vault} />;
}

function SquadsMultisigDetails({ programAuthority, vault }: { programAuthority: PublicKey; vault: SquadsVault }) {
    const { cluster, url } = useCluster();
    const squadsProgramAddress = getOwn(SQUADS_PROGRAM_ADDRESS, vault.version);
    const { isLoading: isIdlLoading, program: anchorProgram } = useAnchorProgram({
        cluster,
        programAddress: squadsProgramAddress,
        select: getAnchorAccountIdls,
        url,
    });
    const { data: squadInfo, error: squadInfoError } = useSquadsMultisig({ anchorProgram, cluster, vault });
    // Without a Squads IDL there is no account client, so useSquadsMultisig makes no request.
    const isSquadInfoUnavailable = squadInfoError !== undefined || (!isIdlLoading && !anchorProgram);

    let members: PublicKey[];
    if (squadInfo !== undefined && squadInfo?.version === 'v4') {
        members = squadInfo.multisig.members.map(obj => obj.key) ?? [];
    } else {
        members = squadInfo?.multisig.keys ?? [];
    }

    return (
        <OverviewCard title="Upgrade Authority Multisig Information">
            <KeyValueRows
                rows={[
                    {
                        label: 'Multisig Program',
                        value: vault.version === 'v4' ? 'Squads V4' : 'Squads V3',
                    },
                    {
                        label: 'Multisig Program Id',
                        value: <Address address={squadsProgramAddress} link />,
                    },
                    {
                        label: 'Multisig Account',
                        value: <Address address={vault.multisig} link />,
                    },
                    // Only a vault can sign for a multisig, so a Squads upgrade authority is always one of its vaults
                    {
                        label: 'Multisig Vault',
                        value: <Address pubkey={programAuthority} link />,
                    },
                    {
                        label: 'Multisig Approval Threshold',
                        value: <ApprovalThreshold isUnavailable={isSquadInfoUnavailable} squadInfo={squadInfo} />,
                    },
                    ...members.map((member, idx) => ({
                        label: `Multisig Member ${idx + 1}`,
                        value: <Address pubkey={member} link />,
                    })),
                ]}
            />
        </OverviewCard>
    );
}

function ApprovalThreshold({
    isUnavailable,
    squadInfo,
}: {
    isUnavailable: boolean;
    squadInfo: MinimalMultisigInfo | null | undefined;
}) {
    if (isUnavailable || squadInfo === null) return <span className="text-outer-space-300">Unavailable</span>;
    if (squadInfo === undefined) return <Skeleton className="h-4 w-16" />;
    const memberCount = squadInfo.version === 'v4' ? squadInfo.multisig.members.length : squadInfo.multisig.keys.length;
    return `${squadInfo.multisig.threshold} of ${memberCount}`;
}
