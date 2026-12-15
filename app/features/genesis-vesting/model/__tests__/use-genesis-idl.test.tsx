import { renderHook } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GENESIS_IDL } from '../../__tests__/__fixtures__/genesis-idl';
import { GENESIS_PROGRAM_ADDRESS } from '../../lib/program-id';
import { useGenesisIdl } from '../use-genesis-idl';

const mock = vi.hoisted(() => ({
    error: undefined as unknown,
    idls: undefined as unknown,
    retry: vi.fn(),
    useProgramIdls: vi.fn(),
}));

vi.mock('@entities/idl', () => ({
    useProgramIdls: (...args: unknown[]) => {
        mock.useProgramIdls(...args);
        return { error: mock.error, idls: mock.idls, retry: mock.retry };
    },
}));
vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: Cluster.Devnet, url: 'https://rpc.test' }) }));

describe('useGenesisIdl', () => {
    beforeEach(() => {
        mock.useProgramIdls.mockClear();
        mock.error = undefined;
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

    it('should report a failed request as an error with its retry, not as a missing IDL', () => {
        // useProgramIdls answers `[]` once its retries give up, the same as for a program with no IDL.
        mock.error = new Error('HTTP error (503)');
        mock.idls = [];

        expect(renderHook(() => useGenesisIdl()).result.current).toEqual({ retry: mock.retry, status: 'error' });
    });

    it('should use a Codama IDL that loaded even if a request also failed', () => {
        mock.error = new Error('HTTP error (503)');
        mock.idls = [{ idl: GENESIS_IDL, standard: 'Codama' }];

        expect(renderHook(() => useGenesisIdl()).result.current).toEqual({ idl: GENESIS_IDL, status: 'loaded' });
    });

    it('should return the Codama IDL', () => {
        mock.idls = [{ idl: GENESIS_IDL, standard: 'Codama' }];

        expect(renderHook(() => useGenesisIdl()).result.current).toEqual({ idl: GENESIS_IDL, status: 'loaded' });
    });
});
