import type { CSSProperties } from 'react';

import { MARK_BOTTOM_BAR, MARK_MIDDLE_BAR, MARK_TOP_BAR, WORDMARK_PATHS } from './logo-paths';

export const CHRISTMAS_LOGO_VIEWBOX = { height: 145, width: 456 };

export function BaseChristmasLogo({ tree = false, className }: { tree?: boolean; className?: string }) {
    return (
        <svg
            viewBox={`0 -34 ${CHRISTMAS_LOGO_VIEWBOX.width} ${CHRISTMAS_LOGO_VIEWBOX.height}`}
            className={[tree ? 'xl-tree' : undefined, className].filter(Boolean).join(' ')}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="Solana Explorer"
        >
            <style>{STYLES}</style>
            <defs>
                <linearGradient
                    id="xl-mark"
                    x1="95.6506"
                    y1="23.1675"
                    x2="24.6894"
                    y2="86.7422"
                    gradientUnits="userSpaceOnUse"
                >
                    <stop stopColor="#19FB9B" />
                    <stop offset="1" stopColor="#28E0B9" />
                </linearGradient>
                <clipPath id="xl-tree-clip">
                    <rect x="0" y="9.5" width="110.5" height="23.3" rx="2.5" />
                    <rect x="0" y="43.3" width="110.5" height="23.3" rx="2.5" />
                    <rect x="0" y="77.1" width="110.5" height="23.3" rx="2.5" />
                </clipPath>
                <filter id="xl-glow" x="-1" y="-1" width="3" height="3">
                    <feGaussianBlur stdDeviation="2" result="blur" />
                    <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                    </feMerge>
                </filter>
                <linearGradient id="xl-hat" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#FF5468" />
                    <stop offset="1" stopColor="#DA2340" />
                </linearGradient>
            </defs>
            <HalfTreeBars />
            {LIGHTS.map(({ cx, cy }, index) => (
                <Light key={`${cx}-${cy}`} cx={cx} cy={cy} index={index} />
            ))}
            {WORDMARK_PATHS.map(d => (
                <path key={d} d={d} fill="white" />
            ))}
            <Hat />
        </svg>
    );
}

function Hat() {
    return (
        <g transform="translate(8 4) rotate(22 396 8)">
            <path
                d="M377 5C379 -13 391 -27 409 -29C420 -30 428 -25 432 -16C425 -20 417 -19 413 -13C410 -6 413 1 416 5Z"
                fill="url(#xl-hat)"
                stroke="#A8172C"
                strokeWidth="2"
                strokeLinejoin="round"
            />
            <path d="M413 -13C410 -6 413 1 416 5H407C405 -3 407 -10 413 -13Z" fill="#A8172C" />
            <rect x="372" y="1" width="49" height="12" rx="6" fill="#F4F7F6" />
            <circle cx="432" cy="-16" r="7.5" fill="#F4F7F6" />
        </g>
    );
}

function HalfTreeBars() {
    return (
        <g clipPath="url(#xl-tree-clip)">
            <path className="xl-tree-top" d={MARK_TOP_BAR} fill="url(#xl-mark)" />
            <path className="xl-tree-middle" d={MARK_MIDDLE_BAR} fill="url(#xl-mark)" />
            <path className="xl-tree-bottom" d={MARK_BOTTOM_BAR} fill="url(#xl-mark)" />
        </g>
    );
}

const LIGHTS = [
    { cx: 102, cy: 22 },
    { cx: 89, cy: 57 },
    { cx: 102, cy: 53 },
    { cx: 74, cy: 91 },
    { cx: 88, cy: 87 },
    { cx: 102, cy: 90 },
];

function Light({ cx, cy, index }: { cx: number; cy: number; index: number }) {
    return (
        <g
            className="xl-light"
            style={{ '--xl-blink-offset': `${-index * 0.7}s`, '--xl-delay': `${index * 0.05}s` } as CSSProperties}
        >
            <circle className="xl-light-bulb" cx={cx} cy={cy} r="3" fill="#B07CFF" filter="url(#xl-glow)" />
        </g>
    );
}

const STYLES = `
.xl-tree-top, .xl-tree-middle, .xl-tree-bottom { transform-box: view-box; }
.xl-tree-top, .xl-tree-middle, .xl-tree-bottom { transition: transform 0.4s ease-in-out 0.15s; }
.xl-tree-middle { transform-origin: 60px 55px; transform: translateX(0) scaleX(1); }
.xl-tree .xl-tree-top, .xl-tree .xl-tree-middle, .xl-tree .xl-tree-bottom { transition-duration: 0.4s; transition-delay: 0s; }
.xl-tree .xl-tree-top { transform: translateX(74px); }
.xl-tree .xl-tree-middle { transform: translateX(60px) scaleX(-1); }
.xl-tree .xl-tree-bottom { transform: translateX(46px); }
.xl-light { opacity: 0; transition: opacity 0.15s ease-out; }
.xl-tree .xl-light { opacity: 1; transition-delay: calc(0.4s + var(--xl-delay)); }
.xl-tree .xl-light-bulb { animation: xl-garland 4s var(--xl-blink-offset) infinite; }
@keyframes xl-garland {
    0% { opacity: 0; fill: #B07CFF; animation-timing-function: ease-out; }
    5%, 40% { opacity: 1; fill: #B07CFF; animation-timing-function: ease-in; }
    45%, 49.9% { opacity: 0; fill: #B07CFF; }
    50% { opacity: 0; fill: #FF5468; animation-timing-function: ease-out; }
    55%, 90% { opacity: 1; fill: #FF5468; animation-timing-function: ease-in; }
    95%, 100% { opacity: 0; fill: #FF5468; }
}
@media (prefers-reduced-motion: reduce) {
    .xl-tree-top, .xl-tree-middle, .xl-tree-bottom, .xl-light { transition-duration: 0.01ms !important; transition-delay: 0s !important; }
    .xl-light-bulb { animation: none !important; }
}
`;
