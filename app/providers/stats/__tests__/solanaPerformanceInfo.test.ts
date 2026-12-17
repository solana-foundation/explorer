import { describe, expect, it } from 'vitest';

import { ClusterStatsStatus } from '../solanaClusterStats';
import { type PerformanceInfo, PerformanceInfoActionType, performanceInfoReducer } from '../solanaPerformanceInfo';

const INITIAL: PerformanceInfo = {
    avgTps: null,
    historyMaxTps: 0,
    perfHistory: { long: [], medium: [], short: [] },
    status: ClusterStatsStatus.Loading,
    transactionCount: 0n,
};

describe('performanceInfoReducer', () => {
    it('should keep a sample under 1 TPS rather than round it to zero', () => {
        const state = performanceInfoReducer(INITIAL, {
            data: [{ numSlots: 150n, numTransactions: 3n, samplePeriodSecs: 60 }],
            type: PerformanceInfoActionType.SetPerfSamples,
        });

        expect(state.perfHistory.short).toEqual([0.05]);
        expect(state.historyMaxTps).toBe(0.05);
    });

    it('should keep an empty latest sample as a 0 TPS bar and reading', () => {
        const state = performanceInfoReducer(INITIAL, {
            data: [
                { numSlots: 150n, numTransactions: 0n, samplePeriodSecs: 60 },
                { numSlots: 150n, numTransactions: 3n, samplePeriodSecs: 60 },
            ],
            type: PerformanceInfoActionType.SetPerfSamples,
        });

        expect(state.perfHistory.short).toEqual([0.05, 0]);
        expect(state.avgTps).toBe(0);
    });
});
