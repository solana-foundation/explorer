import { ClusterStatsStatus } from '@providers/stats/solanaClusterStats';
import type { PerformanceSample } from '@providers/stats/solanaPerformanceInfo';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const testState = vi.hoisted(() => ({
    performance: {
        avgTps: 1000,
        historyMaxTps: 2000,
        minuteSamples: undefined as PerformanceSample[] | undefined,
        perfHistory: {
            long: Array<number | null>(30).fill(0),
            medium: Array<number | null>(30).fill(0),
            short: Array<number | null>(30).fill(1000),
        },

        transactionCount: 0n,
    },
}));

vi.mock('@providers/stats/solanaClusterStats', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/stats/solanaClusterStats')>()),
    usePerformanceInfo: () => ({ ...testState.performance, status: ClusterStatsStatus.Ready }),
}));

import { LiveTransactionStatsCard } from '../LiveTransactionStatsCard';

describe('LiveTransactionStatsCard', () => {
    it('should expose an accessible TPS history and lets keyboard users inspect an earlier bar', () => {
        testState.performance.perfHistory.short = Array<number | null>(30).fill(1000);
        testState.performance.perfHistory.short[27] = 1234;

        render(<LiveTransactionStatsCard />);

        const history = screen.getByRole('slider', { name: 'TPS history' });
        expect(history).toHaveAttribute('aria-valuenow', '29');
        expect(history).toHaveAttribute('aria-valuetext', '1,000 TPS · now');

        fireEvent.keyDown(history, { key: 'ArrowLeft' });
        fireEvent.keyDown(history, { key: 'ArrowLeft' });

        expect(history).toHaveAttribute('aria-valuenow', '27');
        expect(history).toHaveAttribute('aria-valuetext', '1,234 TPS · 3min ago');
    });

    it('should announce when the selected bar has no data', () => {
        testState.performance.perfHistory.short = Array<number | null>(30).fill(1000);
        testState.performance.perfHistory.short[27] = null;

        render(<LiveTransactionStatsCard />);

        const history = screen.getByRole('slider', { name: 'TPS history' });
        fireEvent.keyDown(history, { key: 'ArrowLeft' });
        fireEvent.keyDown(history, { key: 'ArrowLeft' });

        expect(history).toHaveAttribute('aria-valuetext', 'No data · 3min ago');
    });

    it('should change the selected history window with range buttons', () => {
        testState.performance.perfHistory.short = Array<number | null>(30).fill(1000);
        testState.performance.perfHistory.medium = Array<number | null>(30).fill(2000);
        testState.performance.perfHistory.long = Array<number | null>(30).fill(3000);

        render(<LiveTransactionStatsCard />);

        expect(screen.getByRole('button', { name: '1h' })).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(screen.getByRole('button', { name: '3h' }));
        expect(screen.getByRole('button', { name: '3h' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('slider', { name: 'TPS history' })).toHaveAttribute(
            'aria-valuetext',
            '2,000 TPS · now',
        );

        fireEvent.click(screen.getByRole('button', { name: '6h' }));
        expect(screen.getByRole('button', { name: '6h' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('slider', { name: 'TPS history' })).toHaveAttribute(
            'aria-valuetext',
            '3,000 TPS · now',
        );
    });

    it('should preserve idle minutes and fractional rates on quiet clusters', () => {
        testState.performance.avgTps = 0.27;
        testState.performance.minuteSamples = [16n, 0n, 3n, 247414n].map(numTransactions => ({
            numSlots: 150n,
            numTransactions,
            samplePeriodSecs: 60,
        }));
        render(<LiveTransactionStatsCard />);
        expect(screen.getByText('0.27')).toBeInTheDocument();
        const slider = screen.getByRole('slider');
        for (const tps of ['0.00', '0.05', '4,124']) {
            fireEvent.keyDown(slider, { key: 'ArrowLeft' });
            expect(slider.getAttribute('aria-valuetext')).toContain(`${tps} TPS`);
        }
    });
});
