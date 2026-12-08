import { Address } from '@components/common/Address';
import { Slot } from '@components/common/Slot';
import { useRefreshAccount } from '@entities/account';
import { type FeatureInfoType, getFeatureInfo } from '@entities/feature-gate';
import { useSlotTime } from '@entities/slot-time';
import { AccountCard } from '@features/account';
import { ClusterEpoch } from '@features/feature-gate';
import type { Account } from '@providers/accounts';
import { PublicKey } from '@solana/web3.js';
import { parseFeatureAccount, useFeatureAccount } from '@utils/parseFeatureAccount';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { ExternalLink as ExternalLinkIcon } from 'react-feather';

import { Badge } from '@/app/components/shared/ui/badge';
import { ExternalLink } from '@/app/components/shared/ui/external-link';
import { type ClusterInfo, EPOCH_INFO_REFRESH_MS, useCluster, useClusterInfo } from '@/app/providers/cluster';
import { type KeyValueRowInput, KeyValueRows, StackedList } from '@/app/shared/ui/key-value';
import { Cluster, clusterName } from '@/app/utils/cluster';
import { getEpochForSlot } from '@/app/utils/epoch-schedule';

import { UnknownAccountCard } from './UnknownAccountCard';

export function FeatureAccountSection({ account }: { account: Account }) {
    const address = account.pubkey.toBase58();

    // Making decision about card rendering upon these factors:
    //  - assume that account could be parsed by its signs
    //  - address matches feature that is present at featureGates.json
    const { isFeature } = useFeatureAccount(account);
    const maybeFeatureInfo = useMemo(() => getFeatureInfo(address), [address]);

    return (
        <ErrorBoundary fallback={<UnknownAccountCard account={account} />}>
            {isFeature ? (
                // use account-specific card that able to parse account' data
                <FeatureCard account={account} />
            ) : (
                // feature that is preset at JSON would not have data about slot. leave it as null
                <BaseFeatureCard
                    account={account}
                    activatedAt={null}
                    address={address}
                    featureInfo={maybeFeatureInfo}
                />
            )}
        </ErrorBoundary>
    );
}

type Props = Readonly<{
    account: Account;
}>;

const FeatureCard = ({ account }: Props) => {
    const feature = parseFeatureAccount(account);
    const featureInfo = useMemo(() => getFeatureInfo(feature.address), [feature.address]);
    const isPending = feature.activatedAt === null;

    return (
        <BaseFeatureCard
            account={account}
            address={feature.address}
            activatedAt={feature.activatedAt}
            featureInfo={featureInfo}
            isPending={isPending}
        />
    );
};

const BaseFeatureCard = ({
    account,
    activatedAt,
    address,
    featureInfo,
    isPending = false,
}: ReturnType<typeof parseFeatureAccount> & {
    account: Account;
    featureInfo?: FeatureInfoType | undefined;
    isPending?: boolean;
}) => {
    const { cluster } = useCluster();
    // A pending feature needs the epoch to tick so the countdown stays live and the account refreshes
    // when the epoch rolls over; an already-activated one reads the epoch once.
    const clusterInfo = useClusterInfo({
        enabled: cluster !== Cluster.Custom,
        refreshInterval: isPending ? EPOCH_INFO_REFRESH_MS : undefined,
    });
    const refresh = useRefreshAccount();
    const currentEpoch = clusterInfo?.epochInfo.epoch;
    const refreshedForEpoch = useRef<bigint | undefined>(undefined);

    useEffect(() => {
        if (!isPending || currentEpoch === undefined) return;
        if (refreshedForEpoch.current === undefined) {
            refreshedForEpoch.current = currentEpoch;
            return;
        }
        if (currentEpoch > refreshedForEpoch.current) {
            refreshedForEpoch.current = currentEpoch;
            refresh(account.pubkey, 'parsed');
        }
    }, [currentEpoch, isPending, refresh, account.pubkey]);

    // The feature's identity first (address, title, description, SIMDs), then where it stands on this cluster.
    const rows: KeyValueRowInput[] = [
        { label: 'Address', value: <Address pubkey={new PublicKey(address)} raw /> },
        featureInfo?.title && {
            label: 'Title',
            value: featureInfo.title,
        },
        featureInfo?.description && {
            label: 'Description',
            value: featureInfo?.description,
        },
        featureInfo && {
            label: 'SIMDs',
            value: (
                <StackedList mono={false}>
                    {featureInfo.simds.map((simd, index) => {
                        const link = featureInfo.simd_link.at(index);
                        return (
                            <li key={index}>
                                {simd && link ? (
                                    <ExternalLink href={link} className="inline-flex items-center gap-1">
                                        SIMD {simd}
                                        <ExternalLinkIcon size={12} />
                                    </ExternalLink>
                                ) : (
                                    <code>No link</code>
                                )}
                            </li>
                        );
                    })}
                </StackedList>
            ),
        },
        {
            // The token Extensions row's badge shape (12px type, `rounded-md`); `soft` keeps the dashkit status colours.
            label: 'Status',
            value:
                activatedAt !== null ? (
                    <Badge tone="soft" variant="success">
                        Active
                    </Badge>
                ) : isPending ? (
                    <Badge tone="soft" variant="warning">
                        Pending activation on {clusterName(cluster)}
                    </Badge>
                ) : (
                    <Badge tone="soft" variant="gray">
                        Not active yet
                    </Badge>
                ),
        },
        activatedAt && {
            label: 'Activated At Slot',
            value: <Slot slot={activatedAt} link />,
        },
        {
            label: 'Cluster Activation',
            value: (
                <ClusterActivationEpochAtCluster
                    cluster={cluster}
                    clusterInfo={clusterInfo}
                    activatedAt={activatedAt}
                    isPending={isPending}
                />
            ),
        },
    ];

    return (
        <AccountCard title="Overview" account={account}>
            <KeyValueRows rows={rows} />
        </AccountCard>
    );
};

function formatCountdown(totalSeconds: number): string {
    if (totalSeconds <= 0) return 'any moment now';
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const parts: string[] = [];
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    if (parts.length === 0 || seconds > 0) parts.push(`${seconds}s`);
    return `~${parts.join(' ')}`;
}

function EpochCountdown({ remainingSlots, msPerSlot }: { remainingSlots: bigint; msPerSlot: number }) {
    const estimatedSeconds = Math.ceil((Number(remainingSlots) * msPerSlot) / 1000);
    const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

    useEffect(() => {
        const target = Date.now() + estimatedSeconds * 1000;
        const tick = () => setSecondsLeft(Math.max(0, Math.ceil((target - Date.now()) / 1000)));
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [estimatedSeconds]);

    if (secondsLeft === null) return null;

    const label = formatCountdown(secondsLeft);

    return (
        <span className="text-dk-warning-on-dark" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {secondsLeft > 0 ? `${label} remaining` : label}
        </span>
    );
}

/**
 * Owns the slot-time request, so it is made where the countdown is about to render. Only a pending
 * feature has one, and a custom cluster never gets this far — asking higher up would put a request on
 * every feature account page, and on a custom cluster it would reach the visitor's own node for nothing.
 */
function PendingEpochCountdown({ remainingSlots }: { remainingSlots: bigint }) {
    const msPerSlot = useSlotTime();
    if (msPerSlot === undefined) return null;

    return (
        <div className="mt-[3px]">
            <EpochCountdown remainingSlots={remainingSlots} msPerSlot={msPerSlot} />
        </div>
    );
}

function ClusterActivationEpochAtCluster({
    cluster,
    clusterInfo,
    activatedAt,
    isPending = false,
}: {
    cluster: Cluster;
    clusterInfo: ClusterInfo | undefined;
    activatedAt: number | null;
    isPending?: boolean;
}) {
    if (cluster === Cluster.Custom) return null;

    // Active or pending, but the cluster epoch data has not arrived (still loading, or the RPC failed): say so
    // rather than a bare dash, which next to an "Active" status would read as "not activated".
    if (activatedAt !== null) {
        if (!clusterInfo?.epochSchedule) return <ActivationUnavailable />;
        const epoch = getEpochForSlot(clusterInfo.epochSchedule, BigInt(activatedAt));
        return <ClusterEpoch cluster={cluster} epoch={epoch} />;
    }

    if (isPending) {
        if (!clusterInfo?.epochInfo) return <ActivationUnavailable />;
        const nextEpoch = clusterInfo.epochInfo.epoch + 1n;
        const remainingSlots = clusterInfo.epochInfo.slotsInEpoch - clusterInfo.epochInfo.slotIndex;
        return (
            <div>
                <ClusterEpoch cluster={cluster} epoch={nextEpoch} />
                <PendingEpochCountdown remainingSlots={remainingSlots} />
            </div>
        );
    }

    return (
        <span className="text-outer-space-300" aria-label="Not activated on this cluster">
            —
        </span>
    );
}

function ActivationUnavailable() {
    return <span className="text-outer-space-300">Unavailable</span>;
}
