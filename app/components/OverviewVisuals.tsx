import { useBuildClusterPath } from '@entities/cluster';
import { useEffect, useRef } from 'react';
import { HelpCircle as CircleHelp } from 'react-feather';
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export function Timer() {
    return (
        <svg
            aria-hidden
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
        >
            <circle cx="12" cy="14" r="8" />
            <path d="M10 2h4M12 14l3-3" />
        </svg>
    );
}
export function Coins() {
    return (
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="16" cy="8" r="6" />
            <path d="M7.5 10A6 6 0 1 0 14 16.5M16 6v4M7 15l2 3" />
        </svg>
    );
}
export function Wave() {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;
        const draw = () => {
            const w = canvas.clientWidth,
                h = canvas.clientHeight,
                d = Math.min(devicePixelRatio, 2);
            canvas.width = w * d;
            canvas.height = h * d;
            ctx.scale(d, d);
            const grad = ctx.createLinearGradient(0, 0, w, 0);
            ['#7352ff', '#955cff', '#b27dff', '#6f89ff', '#26dfdf', '#28ffbd'].forEach((c, i) =>
                grad.addColorStop(i / 5, c),
            );
            ctx.fillStyle = grad;
            for (let j = 0; j < 68; j++) {
                const z = j / 67;
                for (let i = 0; i < w; i += 4.5) {
                    const x = i / w;
                    const y =
                        h *
                        (0.53 +
                            (z - 0.5) * 0.51 +
                            0.21 * Math.sin(10 * x + z * 4) +
                            0.11 * Math.cos(16 * x - z * 4) +
                            0.055 * Math.cos(x * 7 + z * 8));
                    ctx.globalAlpha = (0.28 + 0.67 * z) * Math.min(1, x * 3);
                    ctx.beginPath();
                    ctx.arc(i + z * 38, y, 0.56 + 0.62 * z, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        };
        const observer = new ResizeObserver(draw);
        observer.observe(canvas);
        return () => observer.disconnect();
    }, []);
    return <canvas aria-hidden ref={ref} />;
}
export function Spark({ values, color }: { values: number[]; color: string }) {
    if (values.length < 2) return undefined;
    const min = Math.min(...values),
        range = Math.max(...values) - min || 1;
    const path = values
        .map((v, i) => `${(i ? 'L' : 'M') + (i * 100) / (values.length - 1)} ${31 - (27 * (v - min)) / range}`)
        .join(' ');
    return (
        <svg className="spark" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden>
            <defs>
                <linearGradient id={color} x2="0" y2="1">
                    <stop stopColor={color} stopOpacity=".33" />
                    <stop offset="1" stopColor={color} stopOpacity="0" />
                </linearGradient>
            </defs>
            <path d={`${path} V36 H0Z`} fill={`url(#${color})`} />
            <path d={path} fill="none" stroke={color} strokeLinejoin="round" strokeWidth="1.6" />
        </svg>
    );
}
export function Epoch({
    epoch,
    ms,
}: {
    epoch: { epoch: number; slotIndex: number; slotsInEpoch: number };
    ms: number;
}) {
    const path = useBuildClusterPath();
    const p = epoch.slotIndex / epoch.slotsInEpoch,
        hours = ((epoch.slotsInEpoch - epoch.slotIndex) * ms) / 3600000;
    return (
        <section className="epoch">
            <div className="heading">
                <h2>
                    <Timer />
                    Epoch progress
                </h2>
                <span className="hint" tabIndex={0}>
                    <CircleHelp size={16} />
                    <small>
                        Each epoch spans {fmt(epoch.slotsInEpoch)} slots. Time remaining uses the recent average slot
                        duration.
                    </small>
                </span>
            </div>
            <div className="dial">
                <svg viewBox="0 0 300 174" aria-hidden>
                    {Array.from({ length: 90 }, (_, i) => (
                        <line
                            key={i}
                            x1="150"
                            y1={i % 5 === 0 ? 32 : 27}
                            x2="150"
                            y2="8"
                            stroke={i / 90 < p ? `hsl(${265 - (i / 90) * 110} 86% 68%)` : 'var(--tick)'}
                            strokeWidth="3.1"
                            transform={`rotate(${-100 + (i * 200) / 89} 150 148)`}
                        />
                    ))}
                </svg>
                <div>
                    <strong>{(p * 100).toFixed(2)}%</strong>
                    <a href={path(`/epoch/${epoch.epoch}`)}>Epoch {fmt(epoch.epoch)}</a>
                </div>
            </div>
            <p>
                Slots elapsed{' '}
                <b>
                    {fmt(epoch.slotIndex)} <em>/ {fmt(epoch.slotsInEpoch)}</em>
                </b>
            </p>
            <p>
                Time remaining{' '}
                <b>
                    ~{hours >= 24 ? `${Math.floor(hours / 24)}d ` : ''}
                    {Math.floor(hours % 24)}h {Math.floor((hours * 60) % 60)}m
                </b>
            </p>
        </section>
    );
}
