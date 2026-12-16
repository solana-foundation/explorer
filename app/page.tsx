'use client';

import { Epoch } from '@components/common/Epoch';
import { Slot } from '@components/common/Slot';
import { DeveloperResources } from '@components/DeveloperResources';
import { LiveTransactionStatsCard } from '@components/LiveTransactionStatsCard';
import { Timestamp } from '@components/shared/ui/timestamp';
import { StakingSection } from '@components/StakingSection';
import { StatsNotReady } from '@components/StatsNotReady';
import { AlpenglowCard } from '@features/alpenglow';
import { UpcomingFeatures } from '@features/feature-gate';
import { NetworkActivity } from '@features/network-activity';
import { useCluster } from '@providers/cluster';
import { StatsProvider } from '@providers/stats';
import {
    ClusterStatsStatus,
    useDashboardInfo,
    usePerformanceInfo,
    useStatsProvider,
} from '@providers/stats/solanaClusterStats';
import { PageContainer } from '@shared/ui/page-container/PageContainer';
import { slotsToHumanString } from '@utils/index';
import { percentage } from '@utils/math';
import { memo, useEffect } from 'react';
import { Box, Clock, Layers, Repeat, Watch } from 'react-feather';

export default function Page() {
    return (
        <StatsProvider>
            <PageContainer className="flex flex-col gap-6 pb-14">
                <Overview />
                <NetworkActivity />
                <StakingSection />
                <AlpenglowCard />
                <DeveloperResources />
                <UpcomingFeatures />
            </PageContainer>
        </StatsProvider>
    );
}

function Overview() {
    const { setActive } = useStatsProvider();
    const { url, name } = useCluster();
    useEffect(() => {
        setActive(true);
        return () => setActive(false);
    }, [setActive, url]);
    const info = useDashboardInfo();
    const perf = usePerformanceInfo();
    const ready = info.status === ClusterStatsStatus.Ready && perf.status === ClusterStatsStatus.Ready;
    const { epochInfo, blockTime, msPerSlot_1min, msPerSlot_1h } = info;
    const { epoch, slotIndex, slotsInEpoch, blockHeight, absoluteSlot } = epochInfo;
    return (
        <>
            <div className="relative isolate flex min-h-36 flex-col justify-center overflow-hidden sm:min-h-44">
                <Wave />
                <h1 className="mb-3 text-3xl font-semibold tracking-tight sm:text-4xl">Network overview</h1>
                <div className="flex flex-wrap items-center gap-3 text-sm text-outer-space-200">
                    <span className="flex items-center gap-2">
                        {ready && <span className="h-2 w-2 rounded-full bg-dark-accent" />}
                        {name}
                    </span>
                    {ready && blockTime != undefined && <Timestamp unixTimestamp={Math.floor(blockTime / 1000)} />}
                </div>
            </div>
            {ready ? (
                <dl className="network-metrics mb-0">
                    <div>
                        <dt>
                            <Layers size={16} />
                            Current slot
                        </dt>
                        <dd>
                            <Slot slot={absoluteSlot} link />
                        </dd>
                    </div>
                    <div>
                        <dt>
                            <Box size={16} />
                            Block height
                        </dt>
                        <dd>{blockHeight?.toLocaleString('en-US') ?? '—'}</dd>
                    </div>
                    <div>
                        <dt>
                            <Clock size={16} />
                            Slot time · 1m
                        </dt>
                        <dd>{msPerSlot_1min == undefined ? '—' : `${msPerSlot_1min} ms`}</dd>
                    </div>
                    <div>
                        <dt>
                            <Repeat size={16} />
                            Transactions
                        </dt>
                        <dd>{perf.transactionCount.toLocaleString('en-US')}</dd>
                    </div>
                </dl>
            ) : (
                <div className="network-panel justify-center">
                    <StatsNotReady
                        error={info.status === ClusterStatsStatus.Error || perf.status === ClusterStatsStatus.Error}
                    />
                </div>
            )}
            {ready && (
                <div className="grid gap-6 lg:grid-cols-[1.8fr_1fr]">
                    <LiveTransactionStatsCard />
                    <section className="network-panel">
                        <h2>
                            <Watch className="text-violet-400" size={19} />
                            Epoch progress
                        </h2>
                        <div className="relative mx-auto my-4 w-full max-w-[275px]">
                            <svg viewBox="0 0 300 174" aria-hidden>
                                {Array.from({ length: 90 }, (_, i) => (
                                    <line
                                        key={i}
                                        x1="150"
                                        y1={i % 5 === 0 ? 32 : 27}
                                        x2="150"
                                        y2="8"
                                        stroke={
                                            BigInt(i) * slotsInEpoch < slotIndex * 90n
                                                ? `hsl(${265 - i * 1.2} 86% 68%)`
                                                : '#353947'
                                        }
                                        strokeWidth="3"
                                        transform={`rotate(${-100 + (i * 200) / 89} 150 148)`}
                                    />
                                ))}
                            </svg>
                            <div className="absolute inset-x-0 bottom-[12%] text-center text-sm text-outer-space-200">
                                <strong className="mb-1 block text-3xl font-medium tracking-tight text-white">
                                    {percentage(slotIndex, slotsInEpoch, 2).toFixed(2)}%
                                </strong>
                                Epoch <Epoch epoch={epoch} link />
                            </div>
                        </div>
                        <dl className="mb-0 mt-auto grid gap-2 text-sm text-outer-space-200 [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-1 [&>div]:border-t [&>div]:border-solid [&>div]:border-outer-space-800 [&>div]:pt-2 [&_dd]:m-0 [&_dd]:text-white">
                            <div>
                                <dt>Slots elapsed</dt>
                                <dd>
                                    {slotIndex.toLocaleString('en-US')} / {slotsInEpoch.toLocaleString('en-US')}
                                </dd>
                            </div>
                            <div>
                                <dt>Slot time · 1h</dt>
                                <dd>{msPerSlot_1h} ms</dd>
                            </div>
                            <div>
                                <dt>Time remaining</dt>
                                <dd>~{slotsToHumanString(Number(slotsInEpoch - slotIndex), msPerSlot_1h)}</dd>
                            </div>
                        </dl>
                    </section>
                </div>
            )}
        </>
    );
}

const Wave = memo(function Wave() {
    return (
        <svg
            viewBox="0 0 800 180"
            preserveAspectRatio="none"
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-2/3 opacity-30 sm:opacity-100"
        >
            <defs>
                <linearGradient id="spectrum">
                    <stop stopColor="#985cff" stopOpacity="0" />
                    <stop offset=".35" stopColor="#995aff" />
                    <stop offset=".68" stopColor="#6695ff" />
                    <stop offset="1" stopColor="#22edbc" />
                </linearGradient>
            </defs>
            <g fill="none" stroke="url(#spectrum)" strokeWidth="1.8" strokeDasharray="1 4">
                {Array.from({ length: 52 }, (_, i) => (
                    <path
                        key={i}
                        d={`M0 ${60 + i} C170 ${180 - i * 4} 220 ${-100 + i * 6} 390 ${88 + i} S620 ${5 - i} 800 ${52 + i * 2}`}
                    />
                ))}
            </g>
        </svg>
    );
});
