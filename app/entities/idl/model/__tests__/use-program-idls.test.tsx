import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { swrWrapper, waitForHook } from '@/app/__tests__/swr-hook';
import { Cluster } from '@/app/utils/cluster';

import { IdlVariant } from '../idl-variant';
import { type ProgramIdls, useProgramIdls } from '../use-program-idls';

const mocks = vi.hoisted(() => ({
    fetch: vi.fn(),
    resolveProgramIdlsClient: vi.fn(),
}));

vi.stubGlobal('fetch', mocks.fetch);

// Known clusters go through the real `fetchProgramIdls` (global fetch, stubbed above); the custom-
// cluster client resolver is stubbed so the spec asserts behavior without pulling in `@solana/idl`.
vi.mock('../../api/load-resolve-program-idls', () => ({
    resolveProgramIdlsClient: mocks.resolveProgramIdlsClient,
}));

const PROGRAM_ID = '11111111111111111111111111111111';

const wrapper = swrWrapper({ dedupingInterval: 0, shouldRetryOnError: false });

describe('useProgramIdls', () => {
    beforeEach(() => {
        mocks.fetch.mockReset();
        mocks.resolveProgramIdlsClient.mockReset();
        // Default: the custom-cluster client resolver finds no IDLs.
        mocks.resolveProgramIdlsClient.mockResolvedValue({
            anchorIdl: undefined,
            programMetadataIdl: undefined,
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('known clusters (server route)', () => {
        it('should map the /api/idl-latest payload into one IDL per source', async () => {
            mocks.fetch.mockResolvedValue({
                json: async () => ({
                    idls: { anchor: { name: 'anchor_idl' }, programMetadata: { name: 'pmp_idl' } },
                }),
                ok: true,
            });

            const { result } = renderHook(
                () => useProgramIdls(PROGRAM_ID, 'https://api.mainnet-beta.solana.com', Cluster.Mainnet),
                { wrapper },
            );

            await waitForHook(() => expect(result.current.idls).toBeDefined());
            expect(result.current.idls).toEqual([
                {
                    idl: { name: 'pmp_idl' },
                    idlAddress: undefined,
                    source: IdlVariant.ProgramMetadata,
                    standard: 'Anchor',
                },
                { idl: { name: 'anchor_idl' }, idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Anchor' },
            ]);

            const requestedUrl = mocks.fetch.mock.calls[0]?.[0] as string;
            expect(requestedUrl).toContain('/api/idl-latest');
            expect(requestedUrl).toContain(`programAddress=${PROGRAM_ID}`);
        });

        it('should fall back to empty IDLs on a non-OK response', async () => {
            mocks.fetch.mockResolvedValue({ ok: false, status: 502 });

            const { result } = renderHook(
                () => useProgramIdls(PROGRAM_ID, 'https://api.mainnet-beta.solana.com', Cluster.Mainnet),
                { wrapper },
            );

            await waitForHook(() => expect(result.current.idls).toEqual([]));
        });

        it('should report the error when the IDL fetch fails', async () => {
            mocks.fetch.mockResolvedValue({ ok: false, status: 502 });

            const { result } = renderHook(
                () => useProgramIdls(PROGRAM_ID, 'https://api.mainnet-beta.solana.com', Cluster.Mainnet),
                { wrapper },
            );

            await waitForHook(() => expect(result.current.error).toBeDefined());
            expect(result.current.idls).toEqual([]);
        });

        it('should fetch the IDLs again on retry after a failure', async () => {
            mocks.fetch.mockResolvedValueOnce({ ok: false, status: 502 }).mockResolvedValue({
                json: async () => ({ idls: { programMetadata: { name: 'pmp_idl' } } }),
                ok: true,
            });
            const { result } = renderHook(
                () => useProgramIdls(PROGRAM_ID, 'https://api.mainnet-beta.solana.com', Cluster.Mainnet),
                { wrapper },
            );
            await waitForHook(() => expect(result.current.error).toBeDefined());

            act(() => result.current.retry());

            await waitForHook(() => expect(result.current.idls).toHaveLength(1));
            expect(result.current.error).toBeUndefined();
            expect(mocks.fetch).toHaveBeenCalledTimes(2);
        });
    });

    describe('custom / local clusters (client-side @solana/idl resolver)', () => {
        it('should resolve IDLs client-side against the user RPC and never call the server route', async () => {
            mocks.resolveProgramIdlsClient.mockResolvedValue({
                anchorIdl: { name: 'custom_anchor_idl' },
                programMetadataIdl: { name: 'custom_pmp_idl' },
            });

            const { result } = renderHook(() => useProgramIdls(PROGRAM_ID, 'http://localhost:8899', Cluster.Custom), {
                wrapper,
            });

            await waitForHook(() => expect(result.current.idls).toBeDefined());
            expect(idlBySource(result.current.idls)).toEqual({
                [IdlVariant.Anchor]: { name: 'custom_anchor_idl' },
                [IdlVariant.ProgramMetadata]: { name: 'custom_pmp_idl' },
            });
            // The resolver runs against the user-supplied RPC URL (so localhost works end-to-end).
            expect(mocks.resolveProgramIdlsClient).toHaveBeenCalledWith(
                expect.objectContaining({ programId: PROGRAM_ID, url: 'http://localhost:8899' }),
            );
            // The server route can't reach a user's local validator; custom clusters must not hit it.
            expect(mocks.fetch).not.toHaveBeenCalled();
        });

        it('should return undefined while the client resolver loads', async () => {
            mocks.resolveProgramIdlsClient.mockReturnValue(new Promise(() => undefined));

            const { result } = renderHook(() => useProgramIdls(PROGRAM_ID, 'http://localhost:8899', Cluster.Custom), {
                wrapper,
            });

            await waitForHook(() => expect(mocks.resolveProgramIdlsClient).toHaveBeenCalled());
            expect(result.current.idls).toBeUndefined();
        });

        it('should return no IDLs when the resolver throws', async () => {
            mocks.resolveProgramIdlsClient.mockRejectedValue(new Error('connection refused'));

            const { result } = renderHook(() => useProgramIdls(PROGRAM_ID, 'http://localhost:8899', Cluster.Custom), {
                wrapper,
            });

            await waitForHook(() => expect(result.current.idls).toEqual([]));
        });
    });

    // A known cluster can still point at a local validator (e.g. Mainnet + http://localhost:8899).
    // `shouldUseDirectRpc` returns true for that combination, so resolution must run client-side against
    // the localhost RPC — loading from the local validator, never from real mainnet via the server route.
    describe('known cluster pointed at a local validator', () => {
        it('should resolve client-side against localhost for Mainnet + http://localhost:8899', async () => {
            mocks.resolveProgramIdlsClient.mockResolvedValue({
                anchorIdl: { name: 'local_anchor_idl' },
                programMetadataIdl: undefined,
            });

            const { result } = renderHook(() => useProgramIdls(PROGRAM_ID, 'http://localhost:8899', Cluster.Mainnet), {
                wrapper,
            });

            await waitForHook(() =>
                expect(idlBySource(result.current.idls)).toEqual({
                    [IdlVariant.Anchor]: { name: 'local_anchor_idl' },
                }),
            );
            // Resolved against the user's local RPC URL (the correct network)...
            expect(mocks.resolveProgramIdlsClient).toHaveBeenCalledWith(
                expect.objectContaining({ programId: PROGRAM_ID, url: 'http://localhost:8899' }),
            );
            // ...and the mainnet server route was never queried, so we never read mainnet for a local URL.
            expect(mocks.fetch).not.toHaveBeenCalled();
        });
    });

    describe('idls', () => {
        it('should return undefined while the on-chain IDLs load', async () => {
            mocks.fetch.mockReturnValue(new Promise(() => undefined));

            const { result } = renderHook(
                () => useProgramIdls(PROGRAM_ID, 'https://api.mainnet-beta.solana.com', Cluster.Mainnet),
                { wrapper },
            );

            await waitForHook(() => expect(mocks.fetch).toHaveBeenCalled());
            expect(result.current.idls).toBeUndefined();
        });
    });
});

function idlBySource(idls: ProgramIdls['idls']) {
    return Object.fromEntries((idls ?? []).map(({ idl, source }) => [source, idl]));
}
