import { useRefreshAccount } from '@entities/account';
import { GENESIS_HASHES } from '@entities/chain-id';
import type { TokenInfo } from '@entities/token-info';
import type { Account } from '@providers/accounts';
import { type CacheEntry, FetchStatus } from '@providers/cache';
import { PublicKey } from '@solana/web3.js';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Cluster, ClusterStatus } from '@utils/cluster';
import { useState } from 'react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { createRootWithoutAct } from '@/app/__tests__/root-without-act';

import AddressLayout from '../layout';

const mock = vi.hoisted(() => ({
    asyncTabs: false,
    entry: undefined as CacheEntry<Account> | undefined,
    lookupTokenInfo: vi.fn(),
}));

vi.mock('next/navigation');
vi.mock('@providers/accounts', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/accounts')>()),
    AccountsProvider: ({ children }: { children: React.ReactNode }) => children,
    useAccountInfo: (address: string) => (address === ADDRESS ? mock.entry : undefined),
    useFetchAccountInfo: () => vi.fn(),
}));
vi.mock('@providers/cluster', () => ({
    useCluster: () => ({
        cluster: Cluster.Mainnet,
        genesisHash: GENESIS_HASHES.MAINNET,
        status: ClusterStatus.Connected,
        url: 'https://api.mainnet-beta.solana.com',
    }),
}));
vi.mock('@entities/token-info/api/lookup-token-info', () => ({ lookupTokenInfo: mock.lookupTokenInfo }));
vi.mock('@/app/utils/url', async importOriginal => ({
    ...(await importOriginal<typeof import('@/app/utils/url')>()),
    useBuildClusterPath: () => (pathname: string) => pathname,
    useClusterPath: () => '/address',
}));
vi.mock('@/app/entities/feature-gate', async importOriginal => ({
    ...(await importOriginal<typeof import('@/app/entities/feature-gate')>()),
    useFeatureInfo: () => undefined,
}));
vi.mock('@/app/features/subscriptions', async importOriginal => ({
    ...(await importOriginal<typeof import('@/app/features/subscriptions')>()),
    useIsEventAuthority: () => false,
}));
vi.mock('@components/Header', () => ({
    Header: ({ isTokenInfoLoading, tokenInfo }: { isTokenInfoLoading: boolean; tokenInfo?: TokenInfo }) => (
        <h1>{isTokenInfoLoading ? 'header loading' : (tokenInfo?.name ?? 'header without token info')}</h1>
    ),
}));
vi.mock('@components/account/TokenAccountSection', () => ({ TokenAccountSection: () => null }));
vi.mock('@features/security-txt', () => ({ SecurityNotification: () => null }));
vi.mock('@/app/shared/ui/navigation-tabs', () => ({
    NavigationTabLink: () => null,
    NavigationTabs: ({ children }: { children?: React.ReactNode }) => (mock.asyncTabs ? children : null),
}));

describe('AddressLayout', () => {
    beforeEach(() => {
        mock.asyncTabs = false;
        mock.entry = undefined;
        mock.lookupTokenInfo.mockReset();
        mock.lookupTokenInfo.mockResolvedValue({ kind: 'listed', token: TOKEN_INFO });
    });

    it('should keep the page mounted while a refresh fetches the account', async () => {
        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetched };
        const { rerender } = render(page());
        await userEvent.click(await screen.findByRole('button', { name: 'clicks: 0' }));

        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetching };
        rerender(page());

        expect(screen.getByRole('button', { name: 'clicks: 1' })).toBeInTheDocument();
        expect(screen.queryByText('Loading')).not.toBeInTheDocument();
    });

    it('should show the loading card while the account is fetching and has no data', async () => {
        mock.entry = { status: FetchStatus.Fetching };
        render(page());

        expect(await screen.findByText('Loading')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'clicks: 0' })).not.toBeInTheDocument();
    });

    it('should show the error card when the fetch fails without data', async () => {
        mock.entry = { status: FetchStatus.FetchFailed };
        render(page());

        expect(await screen.findByText('Fetch Failed')).toBeInTheDocument();
        expect(screen.queryByText('Loading')).not.toBeInTheDocument();
    });

    it('should show the loading card while the first token-info request runs', async () => {
        mock.lookupTokenInfo.mockReturnValueOnce(new Promise(() => {}));
        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetched };
        render(page());

        expect(await screen.findByText('Loading')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'header loading' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'clicks: 0' })).not.toBeInTheDocument();
    });

    it('should keep the token info in the header while a refresh fetches the account', async () => {
        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetched };
        const { rerender } = render(page());
        expect(await screen.findByRole('heading', { name: 'USD Coin' })).toBeInTheDocument();

        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetching };
        rerender(page());

        expect(screen.getByRole('heading', { name: 'USD Coin' })).toBeInTheDocument();
    });

    it('should keep the page mounted while a refresh refetches a token without token info', async () => {
        mock.lookupTokenInfo.mockResolvedValueOnce({ kind: 'not-listed' }).mockReturnValueOnce(new Promise(() => {}));
        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetched };
        const { rerender } = render(page());
        await userEvent.click(await screen.findByRole('button', { name: 'clicks: 0' }));

        await userEvent.click(screen.getByRole('button', { name: 'refresh' }));
        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetching };
        rerender(page());

        await waitFor(() => expect(mock.lookupTokenInfo).toHaveBeenCalledTimes(2));
        expect(screen.getByRole('button', { name: 'clicks: 1' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'header without token info' })).toBeInTheDocument();
    });

    it('should keep the page mounted while a refresh refetches token info that failed to load', async () => {
        mock.lookupTokenInfo.mockResolvedValueOnce({ kind: 'unavailable' }).mockReturnValueOnce(new Promise(() => {}));
        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetched };
        const { rerender } = render(page());
        await userEvent.click(await screen.findByRole('button', { name: 'clicks: 0' }));

        await userEvent.click(screen.getByRole('button', { name: 'refresh' }));
        mock.entry = { data: ACCOUNT, status: FetchStatus.Fetching };
        rerender(page());

        await waitFor(() => expect(mock.lookupTokenInfo).toHaveBeenCalledTimes(2));
        expect(screen.getByRole('button', { name: 'clicks: 1' })).toBeInTheDocument();
    });

    it('should keep the page when the compressed NFT lookup for the tabs fails', async () => {
        const dasFailure = new TypeError('Failed to fetch');
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => {
                throw dasFailure;
            }),
        );
        onTestFinished(() => {
            vi.unstubAllGlobals();
            consoleError.mockRestore();
        });
        mock.asyncTabs = true;
        mock.entry = { data: WALLET, status: FetchStatus.Fetched };

        createRootWithoutAct().render(page());

        await waitFor(() => expect(consoleError.mock.calls.flat()).toContain(dasFailure));
        expect(screen.getByRole('button', { name: 'clicks: 0' })).toBeInTheDocument();
    });
});

const ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const FULFILLED_PARAMS = Object.assign(Promise.resolve({ address: ADDRESS }), {
    status: 'fulfilled',
    value: { address: ADDRESS },
});

const ACCOUNT: Account = {
    data: {
        parsed: {
            parsed: {
                info: { decimals: 6, freezeAuthority: null, isInitialized: true, mintAuthority: null, supply: '1' },
                type: 'mint',
            },
            program: 'spl-token',
        },
    },
    executable: false,
    lamports: 1,
    owner: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
    pubkey: new PublicKey(ADDRESS),
    space: 82,
};

const WALLET: Account = {
    data: {},
    executable: false,
    lamports: 1,
    owner: new PublicKey('11111111111111111111111111111111'),
    pubkey: new PublicKey(ADDRESS),
    space: 0,
};

const TOKEN_INFO: TokenInfo = {
    address: ADDRESS,
    decimals: 6,
    name: 'USD Coin',
    symbol: 'USDC',
    verified: true,
};

function page() {
    return (
        <SWRConfig value={{ dedupingInterval: 0, errorRetryInterval: 10, provider: () => new Map() }}>
            <AddressLayout params={FULFILLED_PARAMS}>
                <AccountTab />
            </AddressLayout>
        </SWRConfig>
    );
}

function AccountTab() {
    const refresh = useRefreshAccount();
    const [clicks, setClicks] = useState(0);
    return (
        <>
            <button onClick={() => setClicks(count => count + 1)}>clicks: {clicks}</button>
            <button onClick={() => refresh(ACCOUNT.pubkey, 'parsed')}>refresh</button>
        </>
    );
}
