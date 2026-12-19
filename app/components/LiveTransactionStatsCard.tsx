'use client';

import { StatsNotReady } from '@components/StatsNotReady';
import { ClusterStatsStatus, usePerformanceInfo } from '@providers/stats/solanaClusterStats';
import type { PerformanceSample } from '@providers/stats/solanaPerformanceInfo';
import { memo, useId, useState } from 'react';
import { Activity } from 'react-feather';

const ranges = [
    { fallback: 'short', key: '30m', label: '30m', minutes: 1, samples: 30 },
    { fallback: 'short', key: '1h', label: '1h', minutes: 1, samples: 60 },
    { fallback: 'medium', key: '3h', label: '3h', minutes: 4, samples: 180 },
    { fallback: 'long', key: '6h', label: '6h', minutes: 12, samples: 360 },
] as const;
type Range = (typeof ranges)[number];

export function LiveTransactionStatsCard() {
    const { status, perfHistory, avgTps, minuteSamples, sampledAt } = usePerformanceInfo();
    const [range, setRange] = useState<Range>(ranges[1]);

    return (
        <section className="chart">
            <div className="heading">
                <h2>
                    <Activity />
                    Transactions per second
                </h2>
                <div className="switch">
                    {ranges.map(option => (
                        <button
                            key={option.key}
                            type="button"
                            aria-pressed={option.key === range.key}
                            onClick={() => setRange(option)}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>
            {status === ClusterStatsStatus.Ready || minuteSamples?.length ? (
                <History
                    key={range.key}
                    fallback={perfHistory[range.fallback]}
                    latest={avgTps}
                    minutes={range.minutes}
                    samples={minuteSamples}
                    sampledAt={sampledAt}
                    windowSize={range.samples}
                />
            ) : (
                <StatsNotReady error={status === ClusterStatsStatus.Error} />
            )}
        </section>
    );
}

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

const precise = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
function formatTps(value: number) {
    return (value < 10 ? precise : whole).format(value);
}
const History = memo(function History({
    fallback,
    latest,
    minutes,
    samples: rawSamples,
    sampledAt,
    windowSize,
}: {
    fallback: (number | null)[];
    latest: number | null;
    minutes: number;
    samples?: PerformanceSample[] | undefined;
    sampledAt?: number | undefined;
    windowSize: number;
}) {
    const fill = useId();
    const [cursor, select] = useState<number | null>(null);
    const data = rawSamples?.length
        ? rawSamples
              .slice(0, windowSize)
              .reverse()
              .map(sample => ({ period: sample.samplePeriodSecs, value: sampleValue(sample) }))
        : fallback.map(value => ({ period: minutes * 60, value }));
    const values = data.map(sample => sample.value);
    const valid = values.filter((value): value is number => value !== null && Number.isFinite(value));
    if (!valid.length) return <p>No samples in this range. Try another range. Samples refresh every minute.</p>;

    const average = valid.reduce((sum, value) => sum + value, 0) / valid.length;
    const low = Math.min(...valid),
        high = Math.max(...valid),
        unit = high < 1 ? 0.01 : high < 10 ? 0.1 : high - low < 200 ? 5 : 50;
    const min = Math.max(0, Math.floor(low / unit - 1) * unit);
    const step = Math.max(unit, Math.ceil((high - min + unit) / (5 * unit)) * unit);
    const max = min + step * 5,
        count = values.length;
    const x = (index: number) => (index * 100) / Math.max(1, count - 1);
    const y = (value: number) => (100 * (max - value)) / (max - min);
    const index = Math.min(cursor ?? count - 1, count - 1),
        value = values.at(index);
    const age =
        index === count - 1
            ? 'now'
            : `${Math.round(data.slice(index).reduce((sum, sample) => sum + sample.period, 0) / 60)}min ago`;
    const label = `${value == null ? 'No data' : `${formatTps(value)} TPS`} · ${age}`;
    const time = (timeIndex: number) =>
        new Date(
            (sampledAt ?? Date.now()) - data.slice(timeIndex).reduce((sum, sample) => sum + sample.period, 0) * 1000,
        ).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const line = values.map((current, i) =>
        current == null ? '' : `${values[i - 1] == null ? 'M' : 'L'}${x(i)} ${y(current)}`,
    );
    const areas: string[] = [];
    values.forEach((current, i) => {
        if (current == null) return;
        if (i === 0 || values[i - 1] == null) areas.push(`M${x(i)} 100 L${x(i)} ${y(current)}`);
        else areas[areas.length - 1] += ` L${x(i)} ${y(current)}`;
        if (i === count - 1 || values[i + 1] == null) areas[areas.length - 1] += ` L${x(i)} 100 Z`;
    });

    return (
        <>
            <div className="legend">
                <b>{latest == null ? '—' : formatTps(latest)}</b> TPS <span /> Avg. {formatTps(average)}
            </div>
            <div
                className="plot"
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
                    <div key={tick} className="gridline" style={{ top: `${tick * 20}%` }}>
                        <label>{formatTps(max - tick * step)}</label>
                    </div>
                ))}
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                    <defs>
                        <linearGradient id={fill} x2="0" y2="1">
                            <stop stopColor="#18edb4" stopOpacity=".34" />
                            <stop offset="1" stopColor="#18edb4" stopOpacity=".01" />
                        </linearGradient>
                    </defs>
                    <path d={areas.join(' ')} fill={`url(#${fill})`} />
                    <path
                        d={`M0 ${y(average)} H100`}
                        stroke="var(--purple)"
                        strokeDasharray="6 6"
                        vectorEffect="non-scaling-stroke"
                    />
                    <path
                        d={line.join(' ')}
                        stroke="var(--mint)"
                        strokeWidth="2"
                        vectorEffect="non-scaling-stroke"
                        fill="none"
                        strokeLinejoin="round"
                    />
                </svg>
                {value != null && <i style={{ left: `${x(index)}%`, top: `${y(value)}%` }} />}
                {cursor !== null && (
                    <div className="tooltip" style={{ left: `clamp(60px, ${x(index)}%, 100% - 60px)` }}>
                        {time(index)} · {value == null ? 'No data' : `${formatTps(value)} TPS`}
                    </div>
                )}
                <div className="times">
                    {[0, 1, 2, 3, 4, 5].map(tick => (
                        <label key={tick}>{time(Math.round((tick * (count - 1)) / 5))}</label>
                    ))}
                </div>
            </div>
        </>
    );
});

function sampleValue(sample: PerformanceSample) {
    if (sample.samplePeriodSecs <= 0) return null;
    return Number(sample.numTransactions) / sample.samplePeriodSecs;
}
