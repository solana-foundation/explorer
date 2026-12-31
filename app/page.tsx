'use client';
import './styles/overview.css';

import { DeveloperResources } from '@components/DeveloperResources';
import { LiveTransactionStatsCard } from '@components/LiveTransactionStatsCard';
import { Coins, Epoch, fmt, Spark, Timer, Wave } from '@components/OverviewVisuals';
import { SearchBar } from '@components/SearchBarLoader';
import { StakingSection } from '@components/StakingSection';
import { StatsNotReady } from '@components/StatsNotReady';
import { useBuildClusterPath } from '@entities/cluster';
import { AlpenglowCard } from '@features/alpenglow';
import { ClusterDropdown } from '@features/cluster-switcher';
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
import localFont from 'next/font/local';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Box, ChevronDown, Layers, Menu, Moon, Sun } from 'react-feather';
import useSWR from 'swr';

import { ROUTE_TIMEOUT_MS } from '@/app/shared/lib/timeouts';

const inter = localFont({
    src: './styles/inter/inter-latin-wght-normal.woff2',
    variable: '--overview-font',
    weight: '100 900',
});
export default function Page() {
    return (
        <StatsProvider>
            <Overview />
            <PageContainer className="flex flex-col gap-6 pb-14">
                <StakingSection />
                <AlpenglowCard />
                <DeveloperResources />
                <UpcomingFeatures />
            </PageContainer>
        </StatsProvider>
    );
}

function Header({ light, theme }: { light: boolean; theme: (value: boolean) => void }) {
    const path = useBuildClusterPath();
    const [menu, toggle] = useState('');
    const [view, setView] = useState('overview');
    const headerRef = useRef<HTMLElement>(null);
    useEffect(() => {
        const update = () => setView(location.hash.slice(1) || 'overview');
        const outside = (e: PointerEvent) => {
            if (e.target instanceof Node && !headerRef.current?.contains(e.target) && menu !== 'net') toggle('');
        };
        const escape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') toggle('');
        };
        update();
        window.addEventListener('hashchange', update);
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => {
            window.removeEventListener('hashchange', update);
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [menu]);
    const open = (key: string) => () => toggle(menu === key ? '' : key);
    return (
        <header id="overview" ref={headerRef}>
            <div className="wrap">
                <a href="#overview" className="brand">
                    <svg width="30" height="27" viewBox="0 0 32 28" aria-hidden>
                        <defs>
                            <linearGradient id="sol" x1="1" x2="0" y2="1">
                                <stop stopColor="#00ffac" />
                                <stop offset="1" stopColor="#ae48ff" />
                            </linearGradient>
                        </defs>
                        <path fill="url(#sol)" d="M5 1H32L27 7H0ZM0 11H27L32 17H5ZM5 21H32L27 27H0Z" />
                    </svg>
                    Solana <span>Explorer</span>
                </a>
                <nav className={['mobile', 'tools'].includes(menu) ? 'open' : ''}>
                    {['Overview', 'Blocks', 'Validators', 'Supply'].map(n => (
                        <a
                            key={n}
                            className={view === n.toLowerCase() ? 'selected' : ''}
                            href={`#${n.toLowerCase()}`}
                            onClick={() => toggle('')}
                        >
                            {n}
                        </a>
                    ))}
                    <div className="choice">
                        <button onClick={open('tools')}>
                            Tools <ChevronDown />
                        </button>
                        {menu === 'tools' && (
                            <div className="popup">
                                {Object.entries({
                                    'Feature Gates': 'feature-gates',
                                    Inspector: 'tx/inspector',
                                    MCP: 'mcp/start',
                                }).map(([k, v]) => (
                                    <a key={k} href={path(`/${v}`)}>
                                        {k}
                                        <ArrowUpRight />
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>
                </nav>
                <div className="actions">
                    <div className="choice">
                        <ClusterDropdown
                            className="network"
                            open={menu === 'net'}
                            onOpenChange={v => toggle(v ? 'net' : '')}
                        />
                    </div>
                    <button
                        aria-label="Toggle theme"
                        onClick={() => {
                            theme(!light);
                            localStorage['overviewTheme'] = light ? 'dark' : 'light';
                        }}
                    >
                        {light ? <Moon /> : <Sun />}
                    </button>
                    <button className="mobile" aria-label="Navigation" onClick={open('mobile')}>
                        <Menu />
                    </button>
                </div>
            </div>
        </header>
    );
}
async function loadPrices(url: string): Promise<number[]> {
    const response = await fetch(url, { signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });
    if (!response.ok) throw new Error('Price unavailable');
    return response.json();
}
function Overview() {
    const [light, theme] = useState(false);
    useEffect(() => theme(localStorage['overviewTheme'] === 'light'), []);
    const path = useBuildClusterPath();
    const price = useSWR('/api/sol-history', loadPrices, { errorRetryCount: 2, refreshInterval: 120000 });
    const prices = price.data ?? [];
    const dollars = prices.at(-1);
    const delta = dollars && prices[0] ? (dollars / prices[0] - 1) * 100 : 0;
    const { setActive } = useStatsProvider();
    const { url } = useCluster();
    useEffect(() => {
        setActive(true);
        return () => setActive(false);
    }, [setActive, url]);
    const info = useDashboardInfo();
    const perf = usePerformanceInfo();
    const ready = info.status === ClusterStatsStatus.Ready && perf.status === ClusterStatsStatus.Ready;

    const failed = info.status === ClusterStatsStatus.Error || perf.status === ClusterStatsStatus.Error;
    const epoch = info.epochInfo;
    const recent = (perf.minuteSamples ?? []).slice(0, 30).reverse();
    const times = recent.filter(s => s.numSlots > 0n).map(s => (1000 * s.samplePeriodSecs) / Number(s.numSlots));
    const populated = epoch.slotsInEpoch > 0n && recent.length > 0 && perf.transactionCount > 0n;
    return (
        <div className={inter.variable + (light ? ' overview light' : ' overview')}>
            <Header light={light} theme={theme} />
            <main className="wrap">
                <div className="hero">
                    <Wave />
                    <h1>
                        Network overview
                        <small className={failed ? 'offline' : ''}>
                            <i />
                            {failed ? (populated ? 'Stale' : 'Offline') : ready ? 'Live' : 'Syncing'}
                        </small>
                    </h1>
                    <div className="hero-search">
                        <SearchBar overview />
                    </div>
                </div>
                {(!populated || failed) && (
                    <section>
                        <StatsNotReady error={failed} />
                    </section>
                )}
                {populated && (
                    <>
                        <section className="metrics">
                            <div>
                                <span className="metric-name">
                                    <Coins />
                                    SOL price
                                </span>
                                <b>{dollars ? `$${dollars.toFixed(2)}` : price.error ? 'Unavailable' : '…'}</b>
                                {dollars && (
                                    <>
                                        <small className={delta < 0 ? 'negative' : 'positive'}>
                                            {delta >= 0 ? '+' : ''}
                                            {delta.toFixed(2)}% <em>24h</em>
                                        </small>
                                        <Spark color={delta < 0 ? 'lightcoral' : 'mediumspringgreen'} values={prices} />
                                    </>
                                )}
                            </div>
                            <div title="Sparkline shows slots per minute over the past 30 samples">
                                <span className="metric-name">
                                    <Box />
                                    Block height
                                </span>
                                <b>{epoch.blockHeight.toLocaleString('en-US')}</b>
                                <a href={path(`/block/${epoch.absoluteSlot}`)}>
                                    Slot {epoch.absoluteSlot.toLocaleString('en-US')} <ArrowUpRight size={13} />
                                </a>
                                <Spark color="mediumpurple" values={recent.map(s => Number(s.numSlots))} />
                            </div>
                            <div>
                                <span className="metric-name">
                                    <Timer />
                                    Slot time
                                </span>
                                <b>
                                    {info.msPerSlot_1min ?? '—'} <em>ms</em>
                                </b>
                                <small>1 min average</small>
                                <Spark color="deepskyblue" values={times} />
                            </div>
                            <div>
                                <span className="metric-name">
                                    <Layers />
                                    Total transactions
                                </span>
                                <b>{perf.transactionCount.toLocaleString('en-US')}</b>
                                <small>+{fmt(Number(recent.at(-1)?.numTransactions))} last minute</small>
                            </div>
                        </section>
                        <div className="panels">
                            <LiveTransactionStatsCard />
                            <Epoch
                                epoch={{
                                    epoch: Number(epoch.epoch),
                                    slotIndex: Number(epoch.slotIndex),
                                    slotsInEpoch: Number(epoch.slotsInEpoch),
                                }}
                                ms={info.msPerSlot_1h}
                            />
                        </div>
                    </>
                )}
                <NetworkActivity />
            </main>
        </div>
    );
}
