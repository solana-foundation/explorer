import { FetchStatus } from '@providers/cache';
import { fireEvent, render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { decodeLock } from '../../__tests__/__fixtures__/genesis-idl';
import { TEAM_LOCK } from '../../__tests__/__fixtures__/lock-accounts';
import { TokenVestingCard } from '../TokenVestingCard';

const mock = vi.hoisted(() => ({
    accountStatus: 0,
    cluster: 0,
    locks: {} as Record<string, unknown>,
    mintInfo: { decimals: 6, supply: '1000000000000000' } as unknown,
    mutate: vi.fn(),
}));

vi.mock('../../model/use-vesting-locks', () => ({
    useVestingLocks: () => ({ idl: { status: 'loaded' }, isValidating: false, mutate: mock.mutate, ...mock.locks }),
}));
vi.mock('@providers/accounts', () => ({
    useAccountInfo: () => ({ status: mock.accountStatus }),
    useMintAccountInfo: () => mock.mintInfo,
}));
vi.mock('@components/common/Address', () => ({ Address: () => null }));
vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: mock.cluster }) }));

describe('TokenVestingCard', () => {
    beforeEach(() => {
        mock.mutate.mockClear();
        mock.locks = {};
        mock.cluster = Cluster.Devnet;
        mock.accountStatus = FetchStatus.Fetched;
        mock.mintInfo = { decimals: 6, supply: '1000000000000000' };
    });

    it('should say vesting needs a token mint when the address loaded and is not one', () => {
        mock.mintInfo = undefined;
        mock.locks = { data: [], error: undefined };
        render(<TokenVestingCard mint={MINT} />);

        expect(screen.getByText('Genesis vesting is only available for token mints.')).toBeInTheDocument();
    });

    it('should say Genesis is unavailable on a cluster where the lookup is never sent', () => {
        // The cluster switcher keeps the route, so /vesting can open on Testnet; it must not spin forever.
        mock.cluster = Cluster.Testnet;
        mock.locks = { data: undefined, error: undefined };
        render(<TokenVestingCard mint={MINT} />);

        expect(screen.getByText('Genesis vesting is not available on this cluster.')).toBeInTheDocument();
    });

    it('should say the locks cannot be read on a cluster where Genesis has no IDL', () => {
        mock.locks = { data: undefined, error: undefined, idl: { status: 'missing' } };
        render(<TokenVestingCard mint={MINT} />);

        expect(screen.getByText('Genesis has not published its IDL on this cluster.')).toBeInTheDocument();
    });

    it('should offer a retry of the IDL when its request failed, not say it is missing', () => {
        const retryIdl = vi.fn();
        mock.locks = { data: undefined, error: undefined, idl: { retry: retryIdl, status: 'error' } };
        render(<TokenVestingCard mint={MINT} />);

        expect(screen.getByText('Failed to load the Genesis IDL.')).toBeInTheDocument();
        expect(screen.queryByText('Genesis has not published its IDL on this cluster.')).not.toBeInTheDocument();
        const retry = screen.getAllByText('Try Again')[0];
        assert.isDefined(retry);
        fireEvent.click(retry);
        expect(retryIdl).toHaveBeenCalledOnce();
        expect(mock.mutate).not.toHaveBeenCalled();
    });

    it('should offer a retry that refetches the locks after a failed load', () => {
        mock.locks = { data: undefined, error: new Error('getProgramAccounts rejected') };
        render(<TokenVestingCard mint={MINT} />);

        expect(screen.getByText('Failed to load vesting locks.')).toBeInTheDocument();
        const retry = screen.getAllByText('Try Again')[0];
        assert.isDefined(retry);
        fireEvent.click(retry);
        expect(mock.mutate).toHaveBeenCalledOnce();
    });

    it('should refetch the locks from the refresh button once loaded', () => {
        mock.locks = { data: [{ account: decodeLock(TEAM_LOCK), address: TEAM_LOCK.address }], error: undefined };
        render(<TokenVestingCard mint={MINT} />);

        fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
        expect(mock.mutate).toHaveBeenCalledOnce();
    });
});

const MINT = '6LNGVeWcQVKDPNktwSJNFXe3Y5HYWVPWJFnggjSbTFYu';
