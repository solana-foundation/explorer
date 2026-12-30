// @vitest-environment jsdom

import { GENESIS_HASHES } from '@entities/chain-id';
import { toConnectableUrl } from '@entities/cluster';
import { useCluster, useEpochInfo } from '@providers/cluster';
import { renderHook } from '@testing-library/react';
import useSWR from 'swr';
import { assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { Logger } from '@/app/shared/lib/logger';
import { Cluster, clusterSelection, ClusterStatus } from '@/app/utils/cluster';

import type { SearchContext, SearchOptions, SearchProvider, SearchProviderRegistry } from '../../lib/types';
import { resolveProviders, search, useSearch } from '../use-search';
import { createSearchContext } from './provider-test-utils';

vi.mock('@providers/cluster', () => ({
    useCluster: vi.fn(),
    useEpochInfo: vi.fn(),
}));
vi.mock('swr', () => ({ default: vi.fn() }));

const ctx = createSearchContext();

beforeEach(() => {
    vi.clearAllMocks();
});

describe('resolveProviders', () => {
    it('should return results from all providers', async () => {
        const providers = [
            makeProvider('A', 'local', () => [makeResult('A', 'a')]),
            makeProvider('B', 'local', () => [makeResult('B', 'b')]),
        ];

        const results = await resolveProviders(providers, 'test', ctx);

        expect(results).toEqual([makeResult('A', 'a'), makeResult('B', 'b')]);
    });

    it('should return empty array when given no providers', async () => {
        expect(await resolveProviders([], 'test', ctx)).toEqual([]);
    });

    it('should handle async providers', async () => {
        const providers = [makeProvider('Async', 'remote', async () => [makeResult('Async', 'x')])];

        const results = await resolveProviders(providers, 'q', ctx);

        expect(results).toEqual([makeResult('Async', 'x')]);
    });

    it.each([
        [
            'rejected',
            () => {
                throw new Error('boom');
            },
        ],
        ['async rejected', () => Promise.reject(new Error('boom'))],
    ])('should skip %s providers and log an error', async (_, failingSearch) => {
        const providers = [
            makeProvider('Good', 'local', () => [makeResult('Good', 'g')]),
            makeProvider('Bad', 'local', failingSearch),
            makeProvider('AlsoGood', 'local', () => [makeResult('Also', 'a')]),
        ];

        const results = await resolveProviders(providers, 'q', ctx);

        expect(results).toEqual([makeResult('Good', 'g'), makeResult('Also', 'a')]);
        expect(vi.mocked(Logger.error)).toHaveBeenCalledOnce();
        expect(vi.mocked(Logger.error)).toHaveBeenCalledWith(
            expect.objectContaining({ cause: expect.any(Error), message: expect.stringContaining('Bad') }),
            { sentry: true },
        );
    });

    it('should pass query and context to providers', async () => {
        const searchFn = vi.fn(() => []);
        const providers = [makeProvider('Spy', 'local', searchFn)];
        const customCtx = createSearchContext({ currentEpoch: 42n });

        await resolveProviders(providers, 'myquery', customCtx);

        expect(searchFn).toHaveBeenCalledWith('myquery', customCtx);
    });
});

describe('search', () => {
    function makeRegistry(overrides?: Partial<SearchProviderRegistry>): SearchProviderRegistry {
        return { fallback: [], local: [], remote: [], ...overrides };
    }

    it('should return local results when available', async () => {
        const registry = makeRegistry({
            local: [makeProvider('L', 'local', () => [makeResult('Local', 'l')])],
        });

        const results = await search(registry, 'q', ctx);

        expect(results).toEqual([makeResult('Local', 'l')]);
    });

    it('should include remote results after local results', async () => {
        const registry = makeRegistry({
            local: [makeProvider('L', 'local', () => [makeResult('Local', 'l')])],
            remote: [makeProvider('R', 'remote', () => [makeResult('Remote', 'r')])],
        });

        const results = await search(registry, 'q', ctx);

        expect(results).toEqual([makeResult('Local', 'l'), makeResult('Remote', 'r')]);
    });

    it('should use fallback providers when local returns no results', async () => {
        const registry = makeRegistry({
            fallback: [makeProvider('F', 'fallback', () => [makeResult('Fallback', 'f')])],
            local: [makeProvider('L', 'local', () => [])],
        });

        const results = await search(registry, 'q', ctx);

        expect(results).toEqual([makeResult('Fallback', 'f')]);
    });

    it('should skip fallback providers when local has results', async () => {
        const fallbackFn = vi.fn(() => [makeResult('Fallback', 'f')]);
        const registry = makeRegistry({
            fallback: [makeProvider('F', 'fallback', fallbackFn)],
            local: [makeProvider('L', 'local', () => [makeResult('Local', 'l')])],
        });

        const results = await search(registry, 'q', ctx);

        expect(results).toEqual([makeResult('Local', 'l')]);
        expect(fallbackFn).not.toHaveBeenCalled();
    });

    it('should combine fallback and remote when local is empty', async () => {
        const registry = makeRegistry({
            fallback: [makeProvider('F', 'fallback', () => [makeResult('Fallback', 'f')])],
            local: [makeProvider('L', 'local', () => [])],
            remote: [makeProvider('R', 'remote', () => [makeResult('Remote', 'r')])],
        });

        const results = await search(registry, 'q', ctx);

        expect(results).toEqual([makeResult('Fallback', 'f'), makeResult('Remote', 'r')]);
    });

    it('should return empty array when all tiers are empty', async () => {
        const results = await search(makeRegistry(), 'q', ctx);

        expect(results).toEqual([]);
    });

    it('should start remote concurrently with local', async () => {
        let resolveLocal: (results: SearchOptions[]) => void = () => {};
        const remoteSearch = vi.fn(() => [makeResult('Remote', 'r')]);
        const registry = makeRegistry({
            local: [
                makeProvider(
                    'L',
                    'local',
                    () =>
                        new Promise<SearchOptions[]>(resolve => {
                            resolveLocal = resolve;
                        }),
                ),
            ],
            remote: [makeProvider('R', 'remote', remoteSearch)],
        });

        const pending = search(registry, 'q', ctx);

        // Remote should start before local finishes
        expect(remoteSearch).toHaveBeenCalledOnce();
        resolveLocal([makeResult('Local', 'l')]);
        await expect(pending).resolves.toEqual([makeResult('Local', 'l'), makeResult('Remote', 'r')]);
    });

    it('should handle all providers failing gracefully', async () => {
        const registry = makeRegistry({
            fallback: [
                makeProvider('F', 'fallback', () => {
                    throw new Error('fail');
                }),
            ],
            local: [
                makeProvider('L', 'local', () => {
                    throw new Error('fail');
                }),
            ],
            remote: [makeProvider('R', 'remote', () => Promise.reject(new Error('fail')))],
        });

        const results = await search(registry, 'q', ctx);

        expect(results).toEqual([]);
        expect(vi.mocked(Logger.error)).toHaveBeenCalledTimes(3);
    });
});

describe('useSearch', () => {
    const selection = clusterSelection(Cluster.Mainnet);
    const clusterState = {
        ...selection,
        connectableUrl: toConnectableUrl('https://rpc.example'),
        genesisHash: GENESIS_HASHES.MAINNET,
        name: 'Mainnet',
        selection,
        status: ClusterStatus.Connected,
        target: { provider: 'default' as const, url: 'https://rpc.example' },
        url: 'https://rpc.example',
    };

    beforeEach(() => {
        vi.mocked(useCluster).mockReturnValue(clusterState);
        vi.mocked(useEpochInfo).mockReturnValue(undefined);
    });

    it('should not fetch the epoch for a non-numeric query', () => {
        renderHook(() => useSearch('So11111111111111111111111111111111111111112'));

        // Only numeric epoch searches need the epoch bound, so address/signature searches skip the fetch.
        expect(useEpochInfo).toHaveBeenCalledWith({ enabled: false });
    });

    it('should fetch the epoch for a numeric epoch query', () => {
        renderHook(() => useSearch('600'));

        expect(useEpochInfo).toHaveBeenCalledWith({ enabled: true });
    });

    it('should omit the epoch from the SWR key for a non-numeric query', () => {
        renderHook(() => useSearch('someaddress'));

        const call = vi.mocked(useSWR).mock.calls[0];
        assert.isDefined(call);
        const [key] = call;
        expect(key).toEqual(['search', 'someaddress', Cluster.Mainnet, GENESIS_HASHES.MAINNET, undefined]);
    });

    it('should include the current epoch in the SWR key for a numeric query', () => {
        vi.mocked(useEpochInfo).mockReturnValue({
            absoluteSlot: 0n,
            blockHeight: 0n,
            epoch: 500n,
            slotIndex: 0n,
            slotsInEpoch: 432_000n,
        });

        renderHook(() => useSearch('600'));

        const call = vi.mocked(useSWR).mock.calls[0];
        assert.isDefined(call);
        const [key] = call;
        expect(key).toEqual(['search', '600', Cluster.Mainnet, GENESIS_HASHES.MAINNET, '500']);
    });
});

function makeProvider(
    name: string,
    kind: SearchProvider['kind'],
    impl: (query: string, ctx: SearchContext) => SearchOptions[] | Promise<SearchOptions[]>,
): SearchProvider {
    return { kind, name, priority: 0, search: impl };
}

function makeResult(label: string, value: string): SearchOptions {
    return { label, options: [{ label: value, pathname: `/${value}`, value: [value] }] };
}
