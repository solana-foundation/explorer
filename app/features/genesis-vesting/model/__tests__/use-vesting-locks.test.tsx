import { renderHook, waitFor } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import type { ReactNode } from 'react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GENESIS_IDL } from '../../__tests__/__fixtures__/genesis-idl';
import type { GenesisIdl } from '../use-genesis-idl';
import { useVestingLocks } from '../use-vesting-locks';

const mock = vi.hoisted(() => ({
    cluster: 0,
    fetchVestingLocks: vi.fn(),
    idl: { status: 'loading' } as unknown,
}));

vi.mock('client-only', () => ({}));
vi.mock('../../api/fetch-vesting-locks', () => ({ fetchVestingLocks: mock.fetchVestingLocks }));
vi.mock('../use-genesis-idl', () => ({ useGenesisIdl: () => mock.idl }));
vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: mock.cluster, url: 'https://rpc.test' }) }));

describe('useVestingLocks', () => {
    beforeEach(() => {
        mock.cluster = Cluster.Devnet;
        mock.fetchVestingLocks.mockReset();
        mock.fetchVestingLocks.mockResolvedValue([]);
        mock.idl = { idl: GENESIS_IDL, status: 'loaded' } satisfies GenesisIdl;
    });

    it('should look up the locks of the mint with the Genesis IDL', async () => {
        const { result } = renderHook(() => useVestingLocks(MINT), { wrapper });

        await waitFor(() => expect(result.current.data).toEqual([]));
        expect(mock.fetchVestingLocks).toHaveBeenCalledWith('https://rpc.test', MINT, GENESIS_IDL);
        expect(result.current.idl).toMatchObject({ status: 'loaded' });
    });

    it('should wait for the Genesis IDL before looking anything up', () => {
        mock.idl = { status: 'loading' } satisfies GenesisIdl;
        const { result } = renderHook(() => useVestingLocks(MINT), { wrapper });

        expect(mock.fetchVestingLocks).not.toHaveBeenCalled();
        expect(result.current).toMatchObject({ data: undefined, idl: { status: 'loading' } });
    });

    it('should send no lookup on a cluster where Genesis has no IDL', () => {
        // Mainnet until the IDL is uploaded there: the page must not scan the program for nothing.
        mock.idl = { status: 'missing' } satisfies GenesisIdl;
        const { result } = renderHook(() => useVestingLocks(MINT), { wrapper });

        expect(mock.fetchVestingLocks).not.toHaveBeenCalled();
        expect(result.current).toMatchObject({ data: undefined, idl: { status: 'missing' } });
    });

    it('should send no lookup while the Genesis IDL failed to load, and pass its retry on', () => {
        const retry = vi.fn();
        mock.idl = { retry, status: 'error' } satisfies GenesisIdl;
        const { result } = renderHook(() => useVestingLocks(MINT), { wrapper });

        expect(mock.fetchVestingLocks).not.toHaveBeenCalled();
        expect(result.current).toMatchObject({ data: undefined, idl: { retry, status: 'error' } });
    });

    it('should send no lookup on a cluster Genesis is not deployed to', () => {
        mock.cluster = Cluster.Testnet;
        renderHook(() => useVestingLocks(MINT), { wrapper });

        expect(mock.fetchVestingLocks).not.toHaveBeenCalled();
    });
});

const MINT = '6LNGVeWcQVKDPNktwSJNFXe3Y5HYWVPWJFnggjSbTFYu';

// A fresh cache per test, so one test's locks never answer another's.
function wrapper({ children }: { children: ReactNode }) {
    return <SWRConfig value={{ dedupingInterval: 0, provider: () => new Map() }}>{children}</SWRConfig>;
}
