import { gen } from '@__fixtures__/gen';
import type { RawInstruction } from '@explorer/parsers/transaction';
import { address } from '@solana/kit';
import { act, renderHook } from '@testing-library/react';
import { Cluster, DEVNET_URL } from '@utils/cluster';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FAST_RETRY, settleRetries, swrWrapper, waitForHook } from '@/app/__tests__/swr-hook';
import { UPSTREAM_TIMEOUT_MS } from '@/app/shared/lib/timeouts';

const mocks = await vi.hoisted(async () => {
    const { Cluster } = await import('@utils/cluster');
    const queue = vi.fn((task: () => Promise<unknown>) => task());
    return {
        createRateLimitedQueue: vi.fn(() => queue),
        fetchRawTransaction: vi.fn(),
        getInstructionSummaries: vi.fn(),
        logWarning: vi.fn(),
        queue,
        useCluster: vi.fn(() => ({ cluster: Cluster.Devnet, url: 'https://api.devnet.solana.com' })),
    };
});

vi.mock('@entities/transaction-data', () => ({
    fetchRawTransaction: mocks.fetchRawTransaction,
    getInstructionSummaries: mocks.getInstructionSummaries,
}));
vi.mock('@providers/cluster', () => ({ useCluster: mocks.useCluster }));
vi.mock('@/app/shared/lib/logger', () => ({ Logger: { warn: mocks.logWarning } }));
// The real queue spends its budget across tests in this file and would pause the later ones.
vi.mock('../../lib/rate-limited-queue', async importOriginal => ({
    ...(await importOriginal<typeof import('../../lib/rate-limited-queue')>()),
    createRateLimitedQueue: mocks.createRateLimitedQueue,
}));

import { TaskSkippedError } from '../../lib/rate-limited-queue';
import { type RowTransactionState, useRowTransaction } from '../use-row-transaction';

const wrapper = swrWrapper({ ...FAST_RETRY, dedupingInterval: 0 });

const MESSAGE_BYTES = new Uint8Array([1, 2, 3]);
const INSTRUCTIONS: RawInstruction[] = [
    { accounts: [], data: new Uint8Array([1]), programAddress: address(gen.address(1)) },
];
const RAW = { messageBytes: MESSAGE_BYTES, parsedTransaction: { instructions: INSTRUCTIONS } };
const SUMMARIES = [{ name: 'Transfer', programName: 'System Program' }];
// The first attempt and the three automatic retries.
const ATTEMPTS_PER_CHAIN = 4;

afterEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    vi.useRealTimers();
});

describe('useRowTransaction', () => {
    it('should return the message bytes and the summaries of the parsed instructions', async () => {
        mocks.fetchRawTransaction.mockResolvedValue(RAW);
        mocks.getInstructionSummaries.mockReturnValue(SUMMARIES);

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });

        await waitForHook(() =>
            expect(result.current).toEqual({ messageBytes: MESSAGE_BYTES, status: 'loaded', summaries: SUMMARIES }),
        );
        expect(mocks.getInstructionSummaries).toHaveBeenCalledWith(Cluster.Devnet, INSTRUCTIONS);
        expect(mocks.fetchRawTransaction).toHaveBeenCalledOnce();
    });

    it('should fail, not load an empty row, when the summaries throw', async () => {
        mocks.fetchRawTransaction.mockResolvedValue(RAW);
        mocks.getInstructionSummaries.mockImplementation(() => {
            throw new Error('summary failed');
        });

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });

        await waitForHook(() => expect(result.current.status).toBe('failed'));
    });

    it('should keep loading through the automatic retries and fail once they run out', async () => {
        mocks.fetchRawTransaction.mockRejectedValue(new Error('HTTP error (429)'));
        const statuses: RowTransactionState['status'][] = [];

        const { result } = renderHook(
            () => {
                const state = useRowTransaction('sig');
                if (statuses.at(-1) !== state.status) statuses.push(state.status);
                return state;
            },
            { wrapper },
        );

        await waitForHook(() => expect(result.current.status).toBe('failed'));
        expect(statuses).toEqual(['loading', 'failed']);
        expect(mocks.fetchRawTransaction).toHaveBeenCalledTimes(ATTEMPTS_PER_CHAIN);
        expect(mocks.queue).toHaveBeenCalledTimes(ATTEMPTS_PER_CHAIN);
    });

    it('should fetch only when the queue runs the task', async () => {
        mocks.queue.mockReturnValue(new Promise(() => {}));

        renderHook(() => useRowTransaction('sig'), { wrapper });
        await waitForHook(() => expect(mocks.queue).toHaveBeenCalledOnce());
        await settleRetries();

        expect(mocks.fetchRawTransaction).not.toHaveBeenCalled();
    });

    it('should not retry or report a fetch that the queue skips', async () => {
        mocks.queue.mockRejectedValue(new TaskSkippedError());

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        await waitForHook(() => expect(mocks.queue).toHaveBeenCalledOnce());
        await settleRetries();

        expect(mocks.queue).toHaveBeenCalledOnce();
        expect(mocks.logWarning).not.toHaveBeenCalled();
        expect(result.current).toEqual({ status: 'loading' });
    });

    it('should log one warning for Sentry, after the last automatic retry', async () => {
        const warningsAtEachAttempt: number[] = [];
        mocks.fetchRawTransaction.mockImplementation(async () => {
            warningsAtEachAttempt.push(mocks.logWarning.mock.calls.length);
            throw new Error('HTTP error (429)');
        });

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        await waitForHook(() => expect(result.current.status).toBe('failed'));

        expect(warningsAtEachAttempt).toEqual([0, 0, 0, 0]);
        expect(mocks.logWarning).toHaveBeenCalledOnce();
        expect(mocks.logWarning).toHaveBeenCalledWith(
            '[transaction-history] row fetch failed after its retries',
            expect.objectContaining({
                sentry: 'always',
                sentryExtras: expect.not.objectContaining({ url: expect.anything() }),
            }),
        );
    });

    it('should wait the retry interval before each automatic retry', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        mocks.fetchRawTransaction.mockRejectedValue(new Error('HTTP error (500)'));
        const retryEverySecond = swrWrapper({ dedupingInterval: 0, errorRetryInterval: 1000 });

        renderHook(() => useRowTransaction('sig'), { wrapper: retryEverySecond });
        for (const attempts of [2, 3, 4]) {
            await act(() => vi.advanceTimersByTimeAsync(999));
            expect(mocks.fetchRawTransaction).toHaveBeenCalledTimes(attempts - 1);
            await act(() => vi.advanceTimersByTimeAsync(1));
            expect(mocks.fetchRawTransaction).toHaveBeenCalledTimes(attempts);
        }
    });

    it('should retry a fetch that hangs past the RPC timeout', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        abortTimeoutsOnFakeTimers();
        mocks.fetchRawTransaction.mockImplementation(hangUntilAborted);
        const retryEverySecond = swrWrapper({ dedupingInterval: 0, errorRetryInterval: 1000 });

        renderHook(() => useRowTransaction('sig'), { wrapper: retryEverySecond });
        await act(() => vi.advanceTimersByTimeAsync(UPSTREAM_TIMEOUT_MS - 1));
        expect(mocks.fetchRawTransaction).toHaveBeenCalledOnce();
        await act(() => vi.advanceTimersByTimeAsync(1 + 1000));
        expect(mocks.fetchRawTransaction).toHaveBeenCalledTimes(2);
    });

    it('should start the RPC timeout when the queue runs the fetch', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        abortTimeoutsOnFakeTimers();
        mocks.queue.mockImplementation(
            task => new Promise(resolve => setTimeout(() => resolve(task()), UPSTREAM_TIMEOUT_MS + 1)),
        );
        mocks.fetchRawTransaction.mockImplementation(
            async (_url: string, _signature: string, { abortSignal }: { abortSignal: AbortSignal }) => {
                abortSignal.throwIfAborted();
                return RAW;
            },
        );
        mocks.getInstructionSummaries.mockReturnValue(SUMMARIES);

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        await act(() => vi.advanceTimersByTimeAsync(UPSTREAM_TIMEOUT_MS + 1));

        expect(result.current.status).toBe('loaded');
    });

    it('should send one more chain of attempts per Retry click', async () => {
        mocks.fetchRawTransaction.mockRejectedValue(new Error('HTTP error (429)'));

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        const failed = await waitForHook(() => failedState(result.current));
        act(() => failed.retry());
        await waitForHook(() => expect(mocks.fetchRawTransaction).toHaveBeenCalledTimes(2 * ATTEMPTS_PER_CHAIN));
        await waitForHook(() => expect(result.current.status).toBe('failed'));
        await settleRetries();

        expect(mocks.fetchRawTransaction).toHaveBeenCalledTimes(2 * ATTEMPTS_PER_CHAIN);
    });

    it('should load when Retry follows a recovered RPC', async () => {
        mocks.fetchRawTransaction.mockRejectedValue(new Error('HTTP error (429)'));
        mocks.getInstructionSummaries.mockReturnValue(SUMMARIES);

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        const failed = await waitForHook(() => failedState(result.current));
        mocks.fetchRawTransaction.mockResolvedValue(RAW);
        act(() => failed.retry());

        await waitForHook(() => expect(result.current.status).toBe('loaded'));
    });

    it('should show loading while a retry runs', async () => {
        mocks.fetchRawTransaction.mockRejectedValue(new Error('HTTP error (429)'));

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        const failed = await waitForHook(() => failedState(result.current));
        mocks.fetchRawTransaction.mockReturnValueOnce(new Promise(() => {}));
        act(() => failed.retry());

        await waitForHook(() => expect(result.current).toEqual({ status: 'loading' }));
    });

    // A null tx is a transient miss (a node that hasn't indexed the signature), not "no instructions".
    // Caching an empty row would blank it permanently under useSWRImmutable.
    it('should not cache an empty row when the transaction is missing', async () => {
        mocks.fetchRawTransaction.mockResolvedValue(null);

        const { result } = renderHook(() => useRowTransaction('sig'), { wrapper });

        await waitForHook(() => expect(result.current.status).toBe('failed'));
        expect(mocks.getInstructionSummaries).not.toHaveBeenCalled();
    });

    it('should fetch only once enabled', async () => {
        mocks.fetchRawTransaction.mockResolvedValue(RAW);
        mocks.getInstructionSummaries.mockReturnValue(SUMMARIES);

        const { rerender, result } = renderHook(({ enabled }) => useRowTransaction('sig', enabled), {
            initialProps: { enabled: false },
            wrapper,
        });
        await settleRetries();
        expect(result.current).toEqual({ status: 'loading' });
        expect(mocks.fetchRawTransaction).not.toHaveBeenCalled();

        rerender({ enabled: true });

        await waitForHook(() => expect(result.current.status).toBe('loaded'));
    });

    it('should fetch with the new URL after the cluster changes', async () => {
        mocks.fetchRawTransaction.mockResolvedValue(RAW);
        mocks.getInstructionSummaries.mockReturnValue(SUMMARIES);

        const { rerender, result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        await waitForHook(() => expect(result.current.status).toBe('loaded'));
        mocks.useCluster.mockReturnValue({ cluster: Cluster.Custom, url: 'http://localhost:8899' });
        rerender();

        await waitForHook(() => expect(mocks.fetchRawTransaction).toHaveBeenCalledTimes(2));
        expect(mocks.fetchRawTransaction).toHaveBeenLastCalledWith('http://localhost:8899', 'sig', expect.anything());
    });

    it('should summarize for the new cluster when the URL stays the same', async () => {
        mocks.fetchRawTransaction.mockResolvedValue(RAW);
        mocks.getInstructionSummaries.mockImplementation((cluster: Cluster) =>
            cluster === Cluster.Devnet ? SUMMARIES : [{ name: 'Transfer', programName: 'Unknown Program' }],
        );
        mocks.useCluster.mockReturnValue({ cluster: Cluster.Custom, url: DEVNET_URL });

        const { rerender, result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        await waitForHook(() => expect(result.current.status).toBe('loaded'));
        mocks.useCluster.mockReturnValue({ cluster: Cluster.Devnet, url: DEVNET_URL });
        rerender();

        await waitForHook(() => expect(result.current).toMatchObject({ summaries: SUMMARIES }));
    });

    it('should show loading, not failed, after a failed row moves to another cluster', async () => {
        mocks.fetchRawTransaction.mockRejectedValue(new Error('HTTP error (429)'));

        const { rerender, result } = renderHook(() => useRowTransaction('sig'), { wrapper });
        await waitForHook(() => expect(result.current.status).toBe('failed'));
        mocks.fetchRawTransaction.mockReturnValue(new Promise(() => {}));
        mocks.useCluster.mockReturnValue({ cluster: Cluster.Custom, url: 'http://localhost:8899' });
        rerender();

        expect(result.current).toEqual({ status: 'loading' });
    });

    it('should share one queue per cluster', async () => {
        mocks.fetchRawTransaction.mockResolvedValue(RAW);
        mocks.getInstructionSummaries.mockReturnValue(SUMMARIES);

        // The module keeps each cluster's queue across tests, so no other test may use these two URLs.
        mocks.useCluster.mockReturnValue({ cluster: Cluster.Mainnet, url: 'https://api.mainnet-beta.solana.com' });
        const { result: mainnetRows, unmount } = renderHook(
            () => [useRowTransaction('sig-1').status, useRowTransaction('sig-2').status],
            { wrapper },
        );
        await waitForHook(() => expect(mainnetRows.current).toEqual(['loaded', 'loaded']));
        unmount();

        mocks.useCluster.mockReturnValue({ cluster: Cluster.Testnet, url: 'https://api.testnet.solana.com' });
        const { result: testnetRow } = renderHook(() => useRowTransaction('sig-3').status, { wrapper });
        await waitForHook(() => expect(testnetRow.current).toBe('loaded'));

        expect(mocks.createRateLimitedQueue).toHaveBeenCalledTimes(2);
    });
});

function abortTimeoutsOnFakeTimers(): void {
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(new DOMException('signal timed out', 'TimeoutError')), ms);
        return controller.signal;
    });
}

function hangUntilAborted(
    _url: string,
    _signature: string,
    { abortSignal }: { abortSignal: AbortSignal },
): Promise<never> {
    return new Promise((_resolve, reject) => {
        abortSignal.addEventListener('abort', () => reject(abortSignal.reason));
    });
}

function failedState(state: RowTransactionState): { retry: () => void } {
    if (state.status !== 'failed') throw new Error(`expected failed, got ${state.status}`);
    return state;
}
