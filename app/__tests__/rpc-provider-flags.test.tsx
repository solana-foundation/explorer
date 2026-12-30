import { clusterSelection, toConnectableUrl } from '@entities/cluster';
import { FetchStatus } from '@providers/cache';
import { StateContext } from '@providers/cluster';
import { address } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { renderHook } from '@testing-library/react';
import { Cluster, ClusterStatus } from '@utils/cluster';
import { type ReactNode, useEffect } from 'react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as getSupplyRoute } from '@/app/api/supply/route';
import { useCollectionNfts } from '@/app/features/nftoken/model/use-collection-nfts';
import { useWalletDelegations, useWalletPlans } from '@/app/features/subscriptions/model/useWalletSubscriptions';
import { useSupply } from '@/app/features/supply/model/use-supply';
import { useVoteAccounts } from '@/app/features/vote/model/vote-accounts';
import { TokensProvider, useAccountOwnedTokens, useFetchAccountOwnedTokens } from '@/app/providers/accounts/tokens';
import { getRpc } from '@/app/shared/lib/rpc/get-rpc';

import { waitForHook } from './swr-hook';

// The shared setup mocks `createSolanaRpc`; these tests need the requests that are really sent.
vi.unmock('@solana/kit');

// A spy on the real function, because a request does not show which provider sent it.
vi.mock('@/app/shared/lib/rpc/get-rpc', async importOriginal => {
    const actual = await importOriginal<typeof import('@/app/shared/lib/rpc/get-rpc')>();
    return { ...actual, getRpc: vi.fn(actual.getRpc) };
});

const WALLET = 'SysvarC1ock11111111111111111111111111111111';

type Reply = { body: Record<string, unknown>; status?: number };
type ReplyName = 'served' | 'missing' | 'limited';
type Row = { browserUrl: string; cluster: Cluster; name: string; serverUrl?: string };
type Caller = {
    name: string;
    /** What the caller ends with, for each reply of the endpoint. */
    outcome: Record<ReplyName, unknown>;
    requests: { method: string; params: unknown }[];
    run: (row: Row) => Promise<unknown>;
    /** The clusters where the caller sends requests. */
    runsOn?: (row: Row) => boolean;
    /** The route reads the server variable of a cluster, and a hook reads the public one. */
    urlOf: (row: Row) => string | undefined;
};

// Local URLs, because supply asks any other endpoint of a known cluster through its route.
const CLUSTERS: Row[] = [
    {
        browserUrl: 'http://localhost:8001',
        cluster: Cluster.Mainnet,
        name: 'mainnet',
        serverUrl: 'http://127.0.0.1:9001',
    },
    {
        browserUrl: 'http://localhost:8002',
        cluster: Cluster.Testnet,
        name: 'testnet',
        serverUrl: 'http://127.0.0.1:9002',
    },
    {
        browserUrl: 'http://localhost:8003',
        cluster: Cluster.Devnet,
        name: 'devnet',
        serverUrl: 'http://127.0.0.1:9003',
    },
    { browserUrl: 'https://custom.rpc.address/', cluster: Cluster.Custom, name: 'custom' },
];

const SERVED: Record<string, unknown> = {
    getProgramAccounts: [],
    getSupply: {
        context: { slot: 1 },
        value: { circulating: 1, nonCirculating: 2, nonCirculatingAccounts: [], total: 3 },
    },
    getTokenAccountsByOwner: { context: { slot: 1 }, value: [] },
    getVoteAccounts: { current: [], delinquent: [] },
};

const REPLIES: Record<ReplyName, (method: string) => Reply> = {
    limited: () => ({ body: {}, status: 429 }),
    missing: () => ({ body: { error: { code: -32601, message: 'Method not found' } } }),
    served: method => ({ body: { result: SERVED[method] } }),
};

// Without `commitment`, because kit leaves out `finalized`, the default of the RPC.
const SUPPLY_REQUEST = { method: 'getSupply', params: [{ excludeNonCirculatingAccountsList: true }] };

const CALLERS: Caller[] = [
    {
        name: 'the token holdings',
        outcome: { limited: FetchStatus.FetchFailed, missing: FetchStatus.FetchFailed, served: FetchStatus.Fetched },
        requests: ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'].map(
            programId => ({
                method: 'getTokenAccountsByOwner',
                params: [WALLET, { programId }, { commitment: 'processed', encoding: 'jsonParsed' }],
            }),
        ),
        run: row => settle(row, useTokenStatus, status => status !== undefined && status !== FetchStatus.Fetching),
        urlOf: row => row.browserUrl,
    },
    {
        name: 'the NFToken collection',
        outcome: { limited: 'failed', missing: 'unsupported', served: 'loaded' },
        requests: [
            programAccounts('nftokf9qcHSYkVSP3P2gUMmV6d4AwjMueXgUu43HyLL', [
                memcmp(0, '6dycNg3Aybe'),
                memcmp(74, WALLET),
            ]),
        ],
        run: row => settle(row, () => useCollectionNfts(address(WALLET)).kind, isLoaded),
        urlOf: row => row.browserUrl,
    },
    {
        name: 'the supply card',
        outcome: { limited: 'failed', missing: 'failed', served: 'ready' },
        requests: [SUPPLY_REQUEST],
        run: row => settle(row, () => useSupply().kind, isLoaded),
        urlOf: row => row.browserUrl,
    },
    {
        name: 'the supply route',
        outcome: { limited: 503, missing: 501, served: 200 },
        requests: [SUPPLY_REQUEST],
        run: async row =>
            (await getSupplyRoute(new Request(`https://explorer.test/api/supply?cluster=${row.cluster}`))).status,
        runsOn: row => row.serverUrl !== undefined,
        urlOf: row => row.serverUrl,
    },
    {
        name: 'the active stake',
        outcome: { limited: 'failed', missing: 'failed', served: 'ready' },
        requests: [{ method: 'getVoteAccounts', params: [{ commitment: 'confirmed' }] }],
        run: row => settle(row, () => useVoteAccounts().kind, isLoaded),
        urlOf: row => row.browserUrl,
    },
    {
        name: 'the wallet subscriptions',
        outcome: { limited: 'failed', missing: 'failed', served: 'loaded' },
        requests: [[memcmp(3, WALLET)], [memcmp(35, WALLET)], [{ dataSize: 491 }, memcmp(1, WALLET)]].map(filters =>
            programAccounts('De1egAFMkMWZSN5rYXRj9CAdheBamobVNubTsi9avR44', filters),
        ),
        run: row => settle(row, useSubscriptionsKind, isLoaded),
        runsOn: row => row.cluster !== Cluster.Testnet,
        urlOf: row => row.browserUrl,
    },
];

const sent: { method: string; params: unknown; url: string }[] = [];
let reply: (method: string) => Reply;

beforeEach(() => {
    vi.mocked(getRpc).mockClear();
    sent.length = 0;
    for (const { browserUrl, name, serverUrl } of CLUSTERS) {
        vi.stubEnv(`NEXT_PUBLIC_RPC_PROVIDER_${name.toUpperCase()}_ENABLED`, 'false');
        if (serverUrl === undefined) continue;
        vi.stubEnv(`NEXT_PUBLIC_${name.toUpperCase()}_RPC_URL`, browserUrl);
        vi.stubEnv(`${name.toUpperCase()}_RPC_URL`, serverUrl);
    }
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        const { method, params } = JSON.parse(String(init.body));
        sent.push({ method, params, url });
        const { body, status = 200 } = reply(method);
        return Response.json({ id: '1', jsonrpc: '2.0', ...body }, { status });
    });
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe.each(CALLERS)('$name — every RPC provider flag off', ({ outcome, requests, run, runsOn, urlOf }) => {
    describe.each(CLUSTERS.filter(row => runsOn?.(row) ?? true))('on $name', row => {
        it.each(['served', 'missing', 'limited'] as const)(
            'should send only its own requests when the method is %s',
            async replyName => {
                reply = REPLIES[replyName];

                expect(await run(row)).toBe(outcome[replyName]);
                expect(sent).toEqual(requests.map(request => ({ ...request, url: urlOf(row) })));
            },
        );
    });
});

// A bare URL also type-checks, and selects the default provider without an error.
describe.each(CALLERS)('$name — the RPC provider flag of the cluster on', ({ run, runsOn, urlOf }) => {
    it.each(CLUSTERS.filter(row => runsOn?.(row) ?? true))('should use the provider of $name', async row => {
        vi.stubEnv(`NEXT_PUBLIC_RPC_PROVIDER_${row.name.toUpperCase()}_ENABLED`, 'true');
        reply = REPLIES.served;

        await run(row);

        const targets = vi.mocked(getRpc).mock.calls.map(([target]) => target);
        expect(targets).not.toHaveLength(0);
        for (const target of targets) expect(target).toEqual({ provider: 'adapting', url: urlOf(row) });
    });
});

function programAccounts(program: string, filters: unknown[]) {
    return {
        method: 'getProgramAccounts',
        params: [program, { commitment: 'confirmed', encoding: 'base64', filters }],
    };
}

function memcmp(offset: number, bytes: string) {
    return { memcmp: { bytes, encoding: 'base58', offset } };
}

function useTokenStatus() {
    const fetchTokens = useFetchAccountOwnedTokens();
    useEffect(() => fetchTokens(new PublicKey(WALLET)), [fetchTokens]);
    return useAccountOwnedTokens(WALLET)?.status;
}

function useSubscriptionsKind() {
    const answers = [useWalletDelegations(WALLET, { suspense: false }), useWalletPlans(WALLET, { suspense: false })];
    if (answers.every(({ error }) => error !== undefined)) return 'failed';
    return answers.every(({ data }) => data !== undefined) ? 'loaded' : 'loading';
}

function isLoaded(kind: unknown) {
    return kind !== 'loading';
}

async function settle<T>(row: Row, hook: () => T, isSettled: (value: T) => boolean): Promise<T> {
    const { result } = renderHook(hook, { wrapper: wrapperFor(row) });
    await waitForHook(() => expect(isSettled(result.current)).toBe(true));
    return result.current;
}

function wrapperFor({ browserUrl, cluster }: Row) {
    const state = {
        connectableUrl: toConnectableUrl(browserUrl),
        selection: clusterSelection(cluster, browserUrl),
        status: ClusterStatus.Connected,
    };
    return function Wrapper({ children }: { children: ReactNode }) {
        return (
            // A retry would repeat a request that the caller itself sends once.
            <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
                <StateContext.Provider value={state}>
                    <TokensProvider>{children}</TokensProvider>
                </StateContext.Provider>
            </SWRConfig>
        );
    };
}
