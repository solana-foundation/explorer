'use client';

import { ExternalLink } from '@components/shared/ui/external-link';
import { StatsNotReady } from '@components/StatsNotReady';
import { ClusterStatsStatus, usePerformanceInfo } from '@providers/stats/solanaClusterStats';
import { memo, useId, useState } from 'react';
import { Activity } from 'react-feather';

const ranges = [
    { key: 'short', label: '30m', minutes: 1 },
    { key: 'medium', label: '2h', minutes: 4 },
    { key: 'long', label: '6h', minutes: 12 },
] as const;
type Range = (typeof ranges)[number];

export function LiveTransactionStatsCard() {
    const { status, perfHistory, avgTps } = usePerformanceInfo();
    const [range, setRange] = useState<Range>(ranges[0]);
    return (
        <section className="network-panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2>
                    <Activity size={19} className="text-dark-accent" />
                    Transactions per second
                </h2>
                <div className="flex gap-1 rounded-lg bg-heavy-metal-900 p-1">
                    {ranges.map(option => (
                        <button
                            key={option.key}
                            type="button"
                            className="cursor-pointer rounded-md border-0 bg-transparent px-3 py-1 text-xs text-outer-space-200 hover:text-white focus-visible:ring-2 focus-visible:ring-dark-accent aria-pressed:bg-outer-space-800 aria-pressed:text-white"
                            aria-pressed={option.key === range.key}
                            onClick={() => setRange(option)}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>
            {status === ClusterStatsStatus.Ready ? (
                <History key={range.key} values={perfHistory[range.key]} minutes={range.minutes} latest={avgTps} />
            ) : (
                <StatsNotReady error={status === ClusterStatsStatus.Error} />
            )}
            <p className="mb-0 mt-auto text-xs text-outer-space-300">
                Confirmation stats on <ExternalLink href="https://www.validators.app">validators.app</ExternalLink> and{' '}
                <ExternalLink href="https://solscan.io">solscan.io</ExternalLink>
            </p>
        </section>
    );
}

const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const count = 30;
const x = (index: number) => (index * 100) / (count - 1);

const History = memo(function History({
    values,
    minutes,
    latest,
}: {
    values: (number | null)[];
    minutes: number;
    latest: number | null;
}) {
    const fill = useId();
    const [cursor, select] = useState<number | null>(null);
    const samples = values.filter((value): value is number => value !== null && Number.isFinite(value));
    if (!samples.length) return <p>No samples in this range. Try another range or wait for the next update.</p>;
    const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const low = Math.min(...samples),
        high = Math.max(...samples);
    const unit = Math.max(1, 10 ** Math.floor(Math.log10(Math.max(1, high - low) / 5)));
    const base = Math.max(0, Math.floor(low / unit - 1) * unit);
    const step = Math.ceil((high - base + unit) / (5 * unit)) * unit;
    const y = (value: number) => 100 - (20 * (value - base)) / step;
    const points = Array.from({ length: count }, (_, i) => values[i + values.length - count] ?? null);
    const index = cursor ?? count - 1;
    const value = points.at(index);
    const age = index === count - 1 ? 'now' : `${(count - index) * minutes}min ago`;
    const label = `${value == null ? 'No data' : `${format.format(value)} TPS`} · ${age}`;
    const paths: string[] = [];
    points.forEach((v, i) => {
        if (v == null) return;
        if (!i || points[i - 1] == null) paths.push(`M${x(i)} 100 L${x(i)} ${y(v)}`);
        else paths[paths.length - 1] += ` L${x(i)} ${y(v)}`;
        if (points[i + 1] == null) paths[paths.length - 1] += ` L${x(i)} 100 Z`;
    });
    return (
        <>
            <div className="my-4 flex items-center gap-2 text-sm text-outer-space-200">
                <strong className="text-3xl font-medium tracking-tight text-white">
                    {latest == null ? '—' : format.format(latest)}
                </strong>{' '}
                TPS <span className="ml-3 w-5 border-t border-dashed border-violet-400" /> Avg. {format.format(average)}
            </div>
            <div
                className="relative mb-10 ml-12 mr-2 h-44 touch-pan-y"
                role="slider"
                aria-label="TPS history"
                tabIndex={0}
                aria-valuemin={0}
                aria-valuemax={count - 1}
                aria-valuenow={index}
                aria-valuetext={label}
                onBlur={() => select(null)}
                onPointerLeave={() => select(null)}
                onKeyDown={event => {
                    const keys = new Map([
                        ['ArrowLeft', index - 1],
                        ['ArrowDown', index - 1],
                        ['ArrowRight', index + 1],
                        ['ArrowUp', index + 1],
                        ['Home', 0],
                        ['End', count - 1],
                    ]);
                    const next = keys.get(event.key);
                    if (next !== undefined) {
                        event.preventDefault();
                        select(Math.max(0, Math.min(count - 1, next)));
                    }
                }}
                onPointerMove={event => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    select(
                        Math.round(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)) * (count - 1)),
                    );
                }}
            >
                {[0, 1, 2, 3, 4, 5].map(tick => (
                    <div
                        key={tick}
                        className="absolute w-full border-t border-dashed border-outer-space-800"
                        style={{ bottom: `${tick * 20}%` }}
                    >
                        <span className="absolute right-full mr-2 -translate-y-1/2 text-xs text-outer-space-300">
                            {format.format(base + tick * step)}
                        </span>
                    </div>
                ))}
                <svg
                    aria-hidden
                    className="absolute inset-0 h-full w-full overflow-visible"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                >
                    <defs>
                        <linearGradient id={fill} x2="0" y2="1">
                            <stop stopColor="#28e9ad" stopOpacity=".32" />
                            <stop offset="1" stopColor="#28e9ad" stopOpacity=".01" />
                        </linearGradient>
                    </defs>
                    <path d={paths.join(' ')} fill={`url(#${fill})`} />
                    <path
                        d={`M0 ${y(average)} H100`}
                        vectorEffect="non-scaling-stroke"
                        stroke="#ad8bff"
                        strokeDasharray="5 5"
                    />
                    <path
                        d={points
                            .map((v, i) => (v == null ? '' : `${(points[i - 1] == null ? 'M' : 'L') + x(i)} ${y(v)}`))
                            .join(' ')}
                        vectorEffect="non-scaling-stroke"
                        stroke="#35e8b3"
                        strokeWidth="2"
                        fill="none"
                        strokeLinejoin="round"
                    />
                </svg>
                {value != null && (
                    <span
                        className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-dark-accent ring-4 ring-dark-accent/20"
                        style={{ left: `${x(index)}%`, top: `${y(value)}%` }}
                    />
                )}
                {cursor !== null && (
                    <span
                        className="pointer-events-none absolute -top-5 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-outer-space-800 px-3 py-2 text-xs"
                        style={{ left: `clamp(78px, ${x(index)}%, 100% - 78px)` }}
                    >
                        {label}
                    </span>
                )}
                <div className="absolute top-full mt-2 flex w-full justify-between text-xs text-outer-space-300">
                    {[30, 20, 10, 0].map(n => (
                        <span key={n}>{n ? formatAge(n * minutes) : 'now'}</span>
                    ))}
                </div>
            </div>
        </>
    );
});

function formatAge(minutes: number) {
    return minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes}m`;
}
