import { ClusterStatsStatus } from '@providers/stats/solanaClusterStats';
import type { PerformanceInfo } from '@providers/stats/solanaPerformanceInfo';
import { render, screen } from '@testing-library/react';
import type { ChartOptions } from 'chart.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { Bar, usePerformanceInfo } = vi.hoisted(() => ({
    Bar: vi.fn((_props: unknown) => null),
    usePerformanceInfo: vi.fn(),
}));
vi.mock('react-chartjs-2', () => ({ Bar }));
vi.mock('@providers/stats/solanaClusterStats', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/stats/solanaClusterStats')>()),
    usePerformanceInfo,
}));

import { LiveTransactionStatsCard } from '../LiveTransactionStatsCard';

const PERFORMANCE_INFO: PerformanceInfo = {
    avgTps: 1000,
    historyMaxTps: 2000,
    perfHistory: { long: [], medium: [], short: [] },
    status: ClusterStatsStatus.Ready,
    transactionCount: 0n,
};

describe('LiveTransactionStatsCard', () => {
    beforeEach(() => {
        usePerformanceInfo.mockReturnValue(PERFORMANCE_INFO);
    });

    it.each([
        ['a cluster under 1 TPS, with two decimals', 0.05, '0.05 TPS'],
        ['mainnet-scale TPS, whole and grouped', 4123.57, '4,124 TPS'],
    ])('should show the TPS of the hovered bar for %s', (_case, raw, expected) => {
        render(<LiveTransactionStatsCard />);

        const tooltip = showTooltip({ dataIndex: 27, raw });

        expect(textOf(tooltip, '.value')).toBe(expected);
        expect(textOf(tooltip, '.label')).toBe('3min ago');
    });

    it('should show the headline TPS of a cluster under 1 TPS', () => {
        usePerformanceInfo.mockReturnValue({ ...PERFORMANCE_INFO, avgTps: 0.27 });

        render(<LiveTransactionStatsCard />);

        expect(screen.getByText('0.27')).toBeInTheDocument();
    });
});

function showTooltip(dataPoint: { dataIndex: number; raw: number }): HTMLElement {
    const props = Bar.mock.calls.at(-1)?.[0] as { options: ChartOptions<'bar'> } | undefined;
    const external = props?.options.plugins?.tooltip?.external;
    if (!external) throw new Error('LiveTransactionStatsCard rendered no chart with an external tooltip');

    const invoke = external as unknown as (args: { chart: unknown; tooltip: unknown }) => void;
    invoke({
        chart: { canvas: { getBoundingClientRect: () => new DOMRect() } },
        tooltip: { body: [{}], caretX: 0, caretY: 0, dataPoints: [dataPoint], opacity: 1 },
    });

    // eslint-disable-next-line testing-library/no-node-access -- imperative Chart.js DOM, not a render
    const tooltip = document.getElementById('chartjs-tooltip');
    if (!tooltip) throw new Error('External tooltip handler created no element');
    return tooltip;
}

function textOf(tooltip: HTMLElement, selector: string): string | undefined {
    return tooltip.querySelector(selector)?.textContent ?? undefined;
}
