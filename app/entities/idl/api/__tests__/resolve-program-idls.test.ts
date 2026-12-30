import { PmpUrlSourceError } from '@solana/idl';
import { type Address, SOLANA_ERROR__JSON_RPC__INTERNAL_ERROR, SolanaError } from '@solana/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveProgramIdls } from '../resolve-program-idls';

const mocks = vi.hoisted(() => ({
    fetchAnchorIdl: vi.fn(),
    fetchPmpIdl: vi.fn(),
}));

// Mock the RPC-backed fetchers; keep the real `parseIdl` so the spec exercises the actual parse +
// JSON-object validation the resolver layers on top.
vi.mock('@solana/idl', async () => {
    const actual = await vi.importActual<typeof import('@solana/idl')>('@solana/idl');
    return {
        ...actual,
        fetchAnchorIdl: mocks.fetchAnchorIdl,
        fetchPmpIdl: mocks.fetchPmpIdl,
    };
});

const PROGRAM = 'C7QLEmDz81Usvy2sYa4xZSdA8EwEcYvZo8iuYZMaqXmj' as Address;
const SYSTEM_PROGRAM = '11111111111111111111111111111111' as Address; // in NON_ANCHOR_PROGRAMS
const ANCHOR_PDA = 'AnchrPDA11111111111111111111111111111111111' as Address;
const PMP_PDA = 'PmpPDA111111111111111111111111111111111111' as Address;

const absent = (address: Address) => ({ address, status: 'absent' });
const found = (address: Address, content: string) => ({ address, content, status: 'ok' });
const corrupt = (address: Address, cause?: unknown) => ({ address, cause, reason: 'payload', status: 'corrupt' });
const urlHosted = (url: string) =>
    corrupt(PMP_PDA, new PmpUrlSourceError(url, 'disabled', 'following URL data sources is disabled'));

function publish({ anchor, pmp }: { anchor?: object; pmp?: object }) {
    mocks.fetchAnchorIdl.mockResolvedValueOnce(anchor ? found(ANCHOR_PDA, JSON.stringify(anchor)) : absent(ANCHOR_PDA));
    mocks.fetchPmpIdl.mockResolvedValueOnce(pmp ? found(PMP_PDA, JSON.stringify(pmp)) : absent(PMP_PDA));
}
const NO_URL_FOLLOWING = { followUrlSources: false };

beforeEach(() => {
    vi.clearAllMocks();
});

describe('resolveProgramIdls', () => {
    it('should resolve both sources when present', async () => {
        publish({ anchor: { instructions: [], name: 'anchor' }, pmp: { name: 'pmp' } });

        const result = await resolveProgramIdls(rpc(), PROGRAM);

        expect(mocks.fetchPmpIdl).toHaveBeenCalledWith(expect.anything(), PROGRAM, NO_URL_FOLLOWING);
        expect(result.anchorIdl).toEqual({ instructions: [], name: 'anchor' });
        expect(result.programMetadataIdl).toEqual({ name: 'pmp' });
        // Each resolved source surfaces the storage account it was read from.
        expect(result.anchorIdlAddress).toBe(ANCHOR_PDA);
        expect(result.programMetadataIdlAddress).toBe(PMP_PDA);
    });

    it('should resolve only the Anchor source when PMP is absent', async () => {
        publish({ anchor: { instructions: [] } });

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
        publish({ anchor: { hello: 'world' }, pmp: { kind: 'rootNode', standard: 'codama' } });

        const result = await resolveProgramIdls(rpc(), PROGRAM);
        expect(result.anchorIdl).toEqual({ hello: 'world' });
        expect(result.programMetadataIdl).toEqual({ kind: 'rootNode', standard: 'codama' });
    });

    it('should treat both-absent as undefined IDLs', async () => {
        publish({});

        const result = await resolveProgramIdls(rpc(), PROGRAM);
        expect(result.anchorIdl).toBeUndefined();
        expect(result.programMetadataIdl).toBeUndefined();
        expect(result.anchorIdlAddress).toBeUndefined();
        expect(result.programMetadataIdlAddress).toBeUndefined();
        expect(result).not.toHaveProperty('hasUnreadableIdl');
    });

    it('should skip the Anchor leg for native/builtin programs and resolve PMP only', async () => {
        mocks.fetchPmpIdl.mockResolvedValueOnce(found(PMP_PDA, JSON.stringify({ name: 'native' })));

        const result = await resolveProgramIdls(rpc(), SYSTEM_PROGRAM);
        expect(mocks.fetchAnchorIdl).not.toHaveBeenCalled();
        expect(mocks.fetchPmpIdl).toHaveBeenCalledWith(expect.anything(), SYSTEM_PROGRAM, NO_URL_FOLLOWING);
        expect(result.anchorIdl).toBeUndefined();
        expect(result.programMetadataIdl).toEqual({ name: 'native' });
        // The PMP account address comes from the resolved PMP fetch.
        expect(result.anchorIdlAddress).toBeUndefined();
        expect(result.programMetadataIdlAddress).toBe(PMP_PDA);
    });

    it('should report a URL-hosted PMP IDL as programMetadataIdlUrl without fetching it', async () => {
        mocks.fetchAnchorIdl.mockResolvedValueOnce(absent(ANCHOR_PDA));
        mocks.fetchPmpIdl.mockResolvedValueOnce(urlHosted('https://example.com/idl.json'));

        const result = await resolveProgramIdls(rpc(), PROGRAM);
        expect(result.programMetadataIdl).toBeUndefined();
        expect(result.programMetadataIdlUrl).toBe('https://example.com/idl.json');
        // No fetch ever reads it, so a later one gives the same result.
        expect(result).not.toHaveProperty('hasUnreadableIdl');
    });

    it.each(['http://localhost:3000/api/v1/changes', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url'])(
        'should drop a non-https IDL URL: %s',
        async url => {
            mocks.fetchAnchorIdl.mockResolvedValueOnce(absent(ANCHOR_PDA));
            mocks.fetchPmpIdl.mockResolvedValueOnce(urlHosted(url));

            const result = await resolveProgramIdls(rpc(), PROGRAM);
            expect(result).not.toHaveProperty('programMetadataIdlUrl');
        },
    );

    it('should report the IDL URL for a native program', async () => {
        mocks.fetchPmpIdl.mockResolvedValueOnce(urlHosted('https://example.com/native.json'));

        const result = await resolveProgramIdls(rpc(), SYSTEM_PROGRAM);
        expect(result.programMetadataIdlUrl).toBe('https://example.com/native.json');
    });

    it('should propagate RPC failures (caller decides 502 vs retry)', async () => {
        const rpcError = new SolanaError(SOLANA_ERROR__JSON_RPC__INTERNAL_ERROR, { __serverMessage: 'boom' });
        mocks.fetchPmpIdl.mockResolvedValueOnce(absent(PMP_PDA));
        mocks.fetchAnchorIdl.mockRejectedValueOnce(rpcError);

        await expect(resolveProgramIdls(rpc(), PROGRAM)).rejects.toBe(rpcError);
    });

    it('should throw a PMP read that the connection drops, which the fetcher returns as corrupt content', async () => {
        const { fetchPmpIdl } = await vi.importActual<typeof import('@solana/idl')>('@solana/idl');
        const dropped = new TypeError('fetch failed');
        mocks.fetchAnchorIdl.mockResolvedValueOnce(absent(ANCHOR_PDA));
        mocks.fetchPmpIdl.mockImplementationOnce(fetchPmpIdl);
        const failing = { getAccountInfo: () => ({ send: () => Promise.reject(dropped) }) } as never;

        await expect(resolveProgramIdls(failing, PROGRAM)).rejects.toBe(dropped);
    });

    it.each([
        ['an Anchor IDL with corrupt bytes', corrupt(ANCHOR_PDA), absent(PMP_PDA)],
        ['an Anchor IDL that is not JSON', found(ANCHOR_PDA, '{"name":'), absent(PMP_PDA)],
        ['a PMP IDL with corrupt bytes', absent(ANCHOR_PDA), corrupt(PMP_PDA)],
    ])('should mark %s as unreadable', async (_case, anchor, pmp) => {
        mocks.fetchAnchorIdl.mockResolvedValueOnce(anchor);
        mocks.fetchPmpIdl.mockResolvedValueOnce(pmp);

        expect(await resolveProgramIdls(rpc(), PROGRAM)).toMatchObject({ hasUnreadableIdl: true });
    });
});

// The resolver never touches the rpc handle itself (it hands it to the mocked fetchers).
function rpc() {
    return {} as never;
}
