import { PmpUrlSourceError } from '@solana/idl';
import { type Address, SOLANA_ERROR__JSON_RPC__INTERNAL_ERROR, SolanaError } from '@solana/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveProgramIdls } from '../resolve-program-idls';

const mocks = vi.hoisted(() => ({
    fetchLatestIdls: vi.fn(),
    fetchPmpIdl: vi.fn(),
}));

// Mock the RPC-backed fetchers; keep the real `parseIdl` so the spec exercises the actual parse +
// JSON-object validation the resolver layers on top.
vi.mock('@solana/idl', async () => {
    const actual = await vi.importActual<typeof import('@solana/idl')>('@solana/idl');
    return {
        ...actual,
        fetchLatestIdls: mocks.fetchLatestIdls,
        fetchPmpIdl: mocks.fetchPmpIdl,
    };
});

const PROGRAM = 'C7QLEmDz81Usvy2sYa4xZSdA8EwEcYvZo8iuYZMaqXmj' as Address;
const SYSTEM_PROGRAM = '11111111111111111111111111111111' as Address; // in NON_ANCHOR_PROGRAMS
const ANCHOR_PDA = 'AnchrPDA11111111111111111111111111111111111' as Address;
const PMP_PDA = 'PmpPDA111111111111111111111111111111111111' as Address;

// fetchLatestIdls returns each source as an empty or single-element array of { content }, plus the
// derived storage-account PDAs at the top level.
const latest = (anchor?: object, pmp?: object, pmpUrl?: string) =>
    ({
        anchor: anchor ? [{ content: JSON.stringify(anchor) }] : [],
        anchorAddress: ANCHOR_PDA,
        pmp: pmp ? [{ content: JSON.stringify(pmp) }] : [],
        pmpAddress: PMP_PDA,
        ...(pmpUrl ? { pmpUrl } : {}),
    }) as never;
const NO_URL_FOLLOWING = { followUrlSources: false };
const ok = (content: object) => ({ address: PMP_PDA, content: JSON.stringify(content), status: 'ok' }) as never;

beforeEach(() => {
    vi.clearAllMocks();
});

describe('resolveProgramIdls', () => {
    it('should resolve both sources via fetchLatestIdls when present', async () => {
        mocks.fetchLatestIdls.mockResolvedValueOnce(latest({ instructions: [], name: 'anchor' }, { name: 'pmp' }));

        const result = await resolveProgramIdls(rpc(), PROGRAM);

        expect(mocks.fetchLatestIdls).toHaveBeenCalledWith(expect.anything(), PROGRAM, NO_URL_FOLLOWING);
        expect(mocks.fetchPmpIdl).not.toHaveBeenCalled();
        expect(result.anchorIdl).toEqual({ instructions: [], name: 'anchor' });
        expect(result.programMetadataIdl).toEqual({ name: 'pmp' });
        // Each resolved source surfaces the storage account it was read from.
        expect(result.anchorIdlAddress).toBe(ANCHOR_PDA);
        expect(result.programMetadataIdlAddress).toBe(PMP_PDA);
    });

    it('should resolve only the Anchor source when PMP is absent', async () => {
        mocks.fetchLatestIdls.mockResolvedValueOnce(latest({ instructions: [] }, undefined));

        const result = await resolveProgramIdls(rpc(), PROGRAM);
        expect(result.anchorIdl).toEqual({ instructions: [] });
        expect(result.programMetadataIdl).toBeUndefined();
        // No address for a source that produced no usable IDL.
        expect(result.anchorIdlAddress).toBe(ANCHOR_PDA);
        expect(result.programMetadataIdlAddress).toBeUndefined();
    });

    it('should not validate IDL shape — any JSON object passes for both sources (detection is client-side)', async () => {
        // No `instructions[]` guard: PMP can be Codama (instructions nested under `program`), so the
        // resolver asserts only "is a JSON object" for both sources; the UI detects the format.
        mocks.fetchLatestIdls.mockResolvedValueOnce(
            latest({ hello: 'world' }, { kind: 'rootNode', standard: 'codama' }),
        );

        const result = await resolveProgramIdls(rpc(), PROGRAM);
        expect(result.anchorIdl).toEqual({ hello: 'world' });
        expect(result.programMetadataIdl).toEqual({ kind: 'rootNode', standard: 'codama' });
    });

    it('should treat both-absent as undefined IDLs', async () => {
        mocks.fetchLatestIdls.mockResolvedValueOnce(latest(undefined, undefined));

        const result = await resolveProgramIdls(rpc(), PROGRAM);
        expect(result.anchorIdl).toBeUndefined();
        expect(result.programMetadataIdl).toBeUndefined();
        expect(result.anchorIdlAddress).toBeUndefined();
        expect(result.programMetadataIdlAddress).toBeUndefined();
    });

    it('should skip the Anchor leg for native/builtin programs and resolve PMP only', async () => {
        mocks.fetchPmpIdl.mockResolvedValueOnce(ok({ name: 'native' }));

        const result = await resolveProgramIdls(rpc(), SYSTEM_PROGRAM);
        // Native → no Anchor PDA lookup, and no fetchLatestIdls (which would do one).
        expect(mocks.fetchLatestIdls).not.toHaveBeenCalled();
        expect(mocks.fetchPmpIdl).toHaveBeenCalledWith(expect.anything(), SYSTEM_PROGRAM, NO_URL_FOLLOWING);
        expect(result.anchorIdl).toBeUndefined();
        expect(result.programMetadataIdl).toEqual({ name: 'native' });
        // The PMP account address comes from the resolved PMP fetch.
        expect(result.anchorIdlAddress).toBeUndefined();
        expect(result.programMetadataIdlAddress).toBe(PMP_PDA);
    });

    it('should report a URL-hosted PMP IDL as programMetadataIdlUrl without fetching it', async () => {
        mocks.fetchLatestIdls.mockResolvedValueOnce(latest(undefined, undefined, 'https://example.com/idl.json'));

        const result = await resolveProgramIdls(rpc(), PROGRAM);
        expect(result.programMetadataIdl).toBeUndefined();
        expect(result.programMetadataIdlUrl).toBe('https://example.com/idl.json');
    });

    it.each(['http://localhost:3000/api/v1/changes', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url'])(
        'should drop a non-https IDL URL: %s',
        async url => {
            mocks.fetchLatestIdls.mockResolvedValueOnce(latest(undefined, undefined, url));

            const result = await resolveProgramIdls(rpc(), PROGRAM);
            expect(result).not.toHaveProperty('programMetadataIdlUrl');
        },
    );

    it('should report the IDL URL for a native program', async () => {
        mocks.fetchPmpIdl.mockResolvedValueOnce({
            address: PMP_PDA,
            authority: null,
            cause: new PmpUrlSourceError(
                'https://example.com/native.json',
                'disabled',
                'following URL data sources is disabled',
            ),
            reason: 'url',
            source: 'pmp',
            status: 'corrupt',
        } as never);

        const result = await resolveProgramIdls(rpc(), SYSTEM_PROGRAM);
        expect(result.programMetadataIdlUrl).toBe('https://example.com/native.json');
    });

    it('should propagate RPC failures (caller decides 502 vs retry)', async () => {
        const rpcError = new SolanaError(SOLANA_ERROR__JSON_RPC__INTERNAL_ERROR, { __serverMessage: 'boom' });
        mocks.fetchLatestIdls.mockRejectedValueOnce(rpcError);

        await expect(resolveProgramIdls(rpc(), PROGRAM)).rejects.toBe(rpcError);
    });
});

// The resolver never touches the rpc handle itself (it hands it to the mocked fetchers).
function rpc() {
    return {} as never;
}
