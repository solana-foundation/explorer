import { renderHook } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GENESIS_IDL } from '../../__tests__/__fixtures__/genesis-idl';
import { GENESIS_PROGRAM_ADDRESS } from '../../lib/program-id';
import { useGenesisIdl } from '../use-genesis-idl';

const mock = vi.hoisted(() => ({ idls: undefined as unknown, useProgramIdls: vi.fn() }));

vi.mock('@entities/idl', () => ({
    useProgramIdls: (...args: unknown[]) => {
        mock.useProgramIdls(...args);
        return { idls: mock.idls };
    },
}));
vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: Cluster.Devnet, url: 'https://rpc.test' }) }));

describe('useGenesisIdl', () => {
    beforeEach(() => {
        mock.useProgramIdls.mockClear();
        mock.idls = undefined;
    });

    it('should ask for the IDLs of the Genesis program on the current cluster', () => {
        renderHook(() => useGenesisIdl());

        expect(mock.useProgramIdls).toHaveBeenCalledWith(GENESIS_PROGRAM_ADDRESS, 'https://rpc.test', Cluster.Devnet);
    });

    it('should be loading while the IDLs load', () => {
        expect(renderHook(() => useGenesisIdl()).result.current).toEqual({ status: 'loading' });
    });

    it('should be missing when the program publishes no IDL', () => {
        mock.idls = [];

        expect(renderHook(() => useGenesisIdl()).result.current).toEqual({ status: 'missing' });
    });

    it('should be missing when the program publishes only an Anchor IDL', () => {
        // Only a Codama IDL describes the lock account the way the decoder reads it.
        mock.idls = [{ idl: { address: GENESIS_PROGRAM_ADDRESS }, standard: 'Anchor' }];

        expect(renderHook(() => useGenesisIdl()).result.current).toEqual({ status: 'missing' });
    });

    it('should return the Codama IDL', () => {
        mock.idls = [{ idl: GENESIS_IDL, standard: 'Codama' }];

        expect(renderHook(() => useGenesisIdl()).result.current).toEqual({ idl: GENESIS_IDL, status: 'loaded' });
    });
});
