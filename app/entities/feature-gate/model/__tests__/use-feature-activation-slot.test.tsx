import { toConnectableUrl } from '@entities/cluster/lib/connectable-url';
import { address } from '@solana/kit';
import { renderHook } from '@testing-library/react';
import { Cluster, ClusterStatus } from '@utils/cluster';
import type { SWRConfiguration } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    type ClusterContext,
    clusterContext,
    connectedTo,
    FAST_RETRY,
    refocusTab,
    settleRetries,
    swrWrapper,
    UNTHROTTLED_FOCUS,
    waitForHook,
} from '@/app/__tests__/swr-hook';
import { Logger } from '@/app/shared/lib/logger';

import { writeCachedActivationSlot } from '../../lib/activation-slot-cache';
import { useFeatureActivationSlot } from '../use-feature-activation-slot';

const EDGENET_URL = 'https://edgenet.solana.com';
const MAINNET_URL = 'https://api.mainnet-beta.solana.com';
const FEATURE = address('8KTXNkRZFexjDHadwxurDbhuchNWptwkzPxVTgVDCMy9');

const mocks = vi.hoisted(() => ({
    cluster: {} as ClusterContext,
    fetchFeatureActivationSlot: vi.fn(),
    getRpc: vi.fn(),
    rpc: {},
}));

vi.mock('@entities/cluster/@x/feature-gate', () => ({ getRpc: mocks.getRpc, useCluster: () => mocks.cluster }));
vi.mock('../../api/fetch-feature-activation-slot', () => ({
    fetchFeatureActivationSlot: mocks.fetchFeatureActivationSlot,
}));

function renderActivationSlot({
    enabled = true,
    swrConfig = {},
}: { enabled?: boolean; swrConfig?: SWRConfiguration } = {}) {
    return renderHook(() => useFeatureActivationSlot(FEATURE, { enabled }), {
        wrapper: swrWrapper({ dedupingInterval: 0, ...FAST_RETRY, ...swrConfig }),
    });
}

describe('useFeatureActivationSlot', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        mocks.cluster = connectedTo(Cluster.Edgenet, EDGENET_URL);
        mocks.getRpc.mockReturnValue(mocks.rpc);
    });

    it('should return undefined while the feature account is unread', () => {
        mocks.fetchFeatureActivationSlot.mockReturnValue(new Promise(() => {}));

        expect(renderActivationSlot().result.current).toBeUndefined();
    });

    it('should read the feature account through the active cluster', async () => {
        mocks.fetchFeatureActivationSlot.mockResolvedValue(0n);

        renderActivationSlot();

        await waitForHook(() => expect(mocks.fetchFeatureActivationSlot).toHaveBeenCalledWith(mocks.rpc, FEATURE));
        expect(mocks.getRpc).toHaveBeenCalledWith(EDGENET_URL);
    });

    it('should drop the previous cluster answer and read again when the cluster changes', async () => {
        mocks.fetchFeatureActivationSlot.mockResolvedValue(0n);
        const { rerender, result } = renderActivationSlot();
        await waitForHook(() => expect(result.current).toBe(0n));

        mocks.fetchFeatureActivationSlot.mockReturnValue(new Promise(() => {}));
        mocks.cluster = connectedTo(Cluster.Mainnet, MAINNET_URL);
        rerender();

        expect(result.current).toBeUndefined();
        await waitForHook(() => expect(mocks.getRpc).toHaveBeenLastCalledWith(MAINNET_URL));
    });

    it.each([
        ['the activation slot', 0n],
        ['null for a feature that is not activated', null],
    ])('should return %s', async (_case, activationSlot) => {
        mocks.fetchFeatureActivationSlot.mockResolvedValue(activationSlot);

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(activationSlot));
    });

    it('should serve a persisted answer without reading the feature account', async () => {
        writeCachedActivationSlot(toConnectableUrl(EDGENET_URL), FEATURE, 123n);

        const { result } = renderActivationSlot();

        await waitForHook(() => expect(result.current).toBe(123n));
        expect(mocks.fetchFeatureActivationSlot).not.toHaveBeenCalled();
    });

    it('should persist the answer it reads so a later read skips the RPC', async () => {
        mocks.fetchFeatureActivationSlot.mockResolvedValue(456n);
        const { result: firstRead } = renderActivationSlot();
        await waitForHook(() => expect(firstRead.current).toBe(456n));

        vi.clearAllMocks();
        mocks.getRpc.mockReturnValue(mocks.rpc);
        const { result: secondRead } = renderActivationSlot();

        await waitForHook(() => expect(secondRead.current).toBe(456n));
        expect(mocks.fetchFeatureActivationSlot).not.toHaveBeenCalled();
    });

    it('should return undefined and log when the read fails', async () => {
        const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
        const cause = new Error('node is unhealthy');
        mocks.fetchFeatureActivationSlot.mockRejectedValue(cause);

        const { result } = renderActivationSlot();

        await waitForHook(() =>
            expect(warn).toHaveBeenCalledWith('[feature-gate] Failed to read the feature account', {
                sentry: 'always',
                sentryExtras: { cause, feature: FEATURE },
            }),
        );
        expect(result.current).toBeUndefined();
    });

    it('should stop after three retries of a failed read', async () => {
        vi.spyOn(Logger, 'warn').mockImplementation(() => {});
        mocks.fetchFeatureActivationSlot.mockRejectedValue(new Error('node is unhealthy'));

        renderActivationSlot();
        await waitForHook(() => expect(mocks.fetchFeatureActivationSlot).toHaveBeenCalledTimes(4));
        await settleRetries();

        expect(mocks.fetchFeatureActivationSlot).toHaveBeenCalledTimes(4);
    });

    it('should not read the feature account again on refocus', async () => {
        mocks.fetchFeatureActivationSlot.mockResolvedValue(null);
        const { result } = renderActivationSlot({ swrConfig: UNTHROTTLED_FOCUS });
        await waitForHook(() => expect(result.current).toBeNull());

        await refocusTab();
        await settleRetries();

        expect(mocks.fetchFeatureActivationSlot).toHaveBeenCalledTimes(1);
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
