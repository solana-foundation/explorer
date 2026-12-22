// @vitest-environment jsdom

import { toConnectableUrl } from '@entities/cluster';
import { renderHook } from '@testing-library/react';
import { Cluster, clusterName, clusterSelection, ClusterStatus, clusterUrl, MAINNET_BETA_URL } from '@utils/cluster';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useCluster } from '@/app/providers/cluster';
import { useWallet } from '@/app/providers/wallet/use-wallet';

import { useExecuteTransaction } from '../transaction/use-execute-transaction';
import { useSimulateTransaction } from '../transaction/use-simulate-transaction';
import { useInstruction } from '../use-instruction';

vi.mock('@/app/providers/cluster');
vi.mock('@/app/providers/wallet/use-wallet');
vi.mock('../transaction/use-execute-transaction');
vi.mock('../transaction/use-simulate-transaction');

describe('useInstruction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('NEXT_PUBLIC_MAINNET_RPC_URL', '');
        vi.mocked(useWallet).mockReturnValue({} as ReturnType<typeof useWallet>);
        vi.mocked(useExecuteTransaction).mockReturnValue({
            executeTx: vi.fn(),
            isExecuting: false,
            lastResult: undefined,
        });
        vi.mocked(useSimulateTransaction).mockReturnValue({
            isSimulating: false,
            lastSimulation: undefined,
            simulate: vi.fn(),
        });
        return () => vi.unstubAllEnvs();
    });

    it('should submit to an endpoint that accepts writes and simulate through the cluster URL', () => {
        const selection = clusterSelection(Cluster.Mainnet);
        const url = clusterUrl(selection);
        vi.mocked(useCluster).mockReturnValue({
            ...selection,
            connectableUrl: toConnectableUrl(url),
            name: clusterName(Cluster.Mainnet),
            selection,
            status: ClusterStatus.Connected,
            url,
        } as ReturnType<typeof useCluster>);

        renderHook(() => useInstruction({ enabled: false }));

        expect(url).toContain('/api/network-read');
        expect(useExecuteTransaction).toHaveBeenCalledWith(
            expect.objectContaining({ connection: expect.objectContaining({ rpcEndpoint: MAINNET_BETA_URL }) }),
        );
        expect(useSimulateTransaction).toHaveBeenCalledWith(
            expect.objectContaining({ connection: expect.objectContaining({ rpcEndpoint: url }) }),
        );
    });
});
