import { address } from '@solana/kit';
import { renderHook } from '@testing-library/react';
import { Cluster, ClusterStatus } from '@utils/cluster';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ClusterContext, clusterContext, connectedTo, swrWrapper, waitForHook } from '@/app/__tests__/swr-hook';
import { Logger } from '@/app/shared/lib/logger';

import { useFeatureActivationSlot } from '../use-feature-activation-slot';

const EDGENET_URL = 'https://edgenet.solana.com';
const FEATURE = address('8KTXNkRZFexjDHadwxurDbhuchNWptwkzPxVTgVDCMy9');

const mocks = vi.hoisted(() => ({
    cluster: {} as ClusterContext,
    fetchFeatureActivationSlot: vi.fn(),
    rpc: {},
}));

vi.mock('@entities/cluster/@x/feature-gate', () => ({ getRpc: () => mocks.rpc, useCluster: () => mocks.cluster }));
vi.mock('../../api/fetch-feature-activation-slot', () => ({
    fetchFeatureActivationSlot: mocks.fetchFeatureActivationSlot,
}));

function renderActivationSlot({ enabled = true }: { enabled?: boolean } = {}) {
    return renderHook(() => useFeatureActivationSlot(FEATURE, { enabled }), {
        wrapper: swrWrapper({ dedupingInterval: 0 }),
    });
}

describe('useFeatureActivationSlot', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.cluster = connectedTo(Cluster.Edgenet, EDGENET_URL);
    });

    it('should return undefined while the feature account is unread', () => {
        mocks.fetchFeatureActivationSlot.mockReturnValue(new Promise(() => {}));

        expect(renderActivationSlot().result.current).toBeUndefined();
    });

    it('should read the feature account through the active cluster', async () => {
        mocks.fetchFeatureActivationSlot.mockResolvedValue(0n);

        renderActivationSlot();

        await waitForHook(() => expect(mocks.fetchFeatureActivationSlot).toHaveBeenCalledWith(mocks.rpc, FEATURE));
    });

    it.each([
        ['the activation slot', 0n],
        ['null for a feature that is not activated', null],
    ])('should return %s', async (_case, activationSlot) => {
        mocks.fetchFeatureActivationSlot.mockResolvedValue(activationSlot);

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(activationSlot));
    });

    it('should return undefined and log when the read fails', async () => {
        const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
        mocks.fetchFeatureActivationSlot.mockRejectedValue(new Error('node is unhealthy'));

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(warn).toHaveBeenCalled());
        expect(result.current).toBeUndefined();
    });

    it('should not read the feature account while disabled', () => {
        const { result } = renderActivationSlot({ enabled: false });

        expect(result.current).toBeUndefined();
        expect(mocks.fetchFeatureActivationSlot).not.toHaveBeenCalled();
    });

    it.each([
        ['connecting', ClusterStatus.Connecting],
        ['failed', ClusterStatus.Failure],
    ])('should not read the feature account while the cluster connection is %s', (_case, status) => {
        mocks.cluster = clusterContext({
            cluster: Cluster.Edgenet,
            connectableUrl: EDGENET_URL,
            status,
            url: EDGENET_URL,
        });

        const { result } = renderActivationSlot();

        expect(result.current).toBeUndefined();
        expect(mocks.fetchFeatureActivationSlot).not.toHaveBeenCalled();
    });

    it('should not read the feature account while the custom URL is unsettled', () => {
        mocks.cluster = clusterContext({
            cluster: Cluster.Custom,
            connectableUrl: undefined,
            status: ClusterStatus.Connecting,
            url: EDGENET_URL,
        });

        const { result } = renderActivationSlot();

        expect(result.current).toBeUndefined();
        expect(mocks.fetchFeatureActivationSlot).not.toHaveBeenCalled();
    });
});
