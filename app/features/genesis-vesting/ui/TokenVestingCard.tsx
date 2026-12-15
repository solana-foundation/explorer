'use client';

import { ErrorCard } from '@components/common/ErrorCard';
import { LoadingCard } from '@components/common/LoadingCard';
import { RefreshButton } from '@components/shared/ui/refresh-button';
import { useAccountInfo, useMintAccountInfo } from '@providers/accounts';
import { FetchStatus } from '@providers/cache';
import { useCluster } from '@providers/cluster';

import { isGenesisCluster } from '../lib/clusters';
import { readVestingLock } from '../lib/read-vesting-lock';
import { useUnixTime } from '../model/use-unix-time';
import { useVestingLocks } from '../model/use-vesting-locks';
import { BaseTokenVesting } from './BaseTokenVesting';

/** Vesting tab content for a token mint. */
export function TokenVestingCard({ mint }: { mint: string }) {
    const { data: accounts, error, idl, isValidating, mutate } = useVestingLocks(mint, { revalidateIfStale: true });
    const mintInfo = useMintAccountInfo(mint);
    const accountLoaded = useAccountInfo(mint)?.status === FetchStatus.Fetched;
    // Vested amounts grow with time, so the locks are evaluated at a clock that keeps ticking while the page is open.
    const now = useUnixTime();
    const { cluster } = useCluster();

    // The lookup is never sent on such a cluster, so without this the card would wait for data forever. The
    // page is reachable there because the cluster switcher keeps the current route.
    if (!isGenesisCluster(cluster)) return <ErrorCard text="Genesis vesting is not available on this cluster." />;
    // Locks are decoded with the IDL Genesis publishes; without one on this cluster they cannot be read.
    if (idl.status === 'missing') return <ErrorCard text="Genesis has not published its IDL on this cluster." />;
    if (idl.status === 'error') return <ErrorCard text="Failed to load the Genesis IDL." retry={idl.retry} />;
    // The route is reachable for any address, and an account that loaded without mint data never gains it.
    if (accountLoaded && !mintInfo) return <ErrorCard text="Genesis vesting is only available for token mints." />;
    if (error && !accounts) return <ErrorCard text="Failed to load vesting locks." retry={() => mutate()} />;
    if (!accounts || !mintInfo) return <LoadingCard />;

    const locks = accounts
        .map(({ address, account }) => ({ address, lock: readVestingLock(account, now) }))
        // getProgramAccounts returns no stable order; largest allocation first keeps the page stable.
        .sort((a, b) => (a.lock.allocation === b.lock.allocation ? 0 : a.lock.allocation > b.lock.allocation ? -1 : 1));

    if (locks.length === 0) return <ErrorCard text="No Genesis vesting locks found for this token." />;

    return (
        <BaseTokenVesting
            locks={locks}
            supply={BigInt(mintInfo.supply)}
            decimals={mintInfo.decimals}
            actions={
                <RefreshButton
                    analyticsSection="genesis_vesting_card"
                    fetching={isValidating}
                    failed={Boolean(error)}
                    onClick={() => mutate()}
                />
            }
        />
    );
}
