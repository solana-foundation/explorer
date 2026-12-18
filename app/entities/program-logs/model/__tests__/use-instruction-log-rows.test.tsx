import { renderHook } from '@testing-library/react';
import { Cluster, DEVNET_URL, MAINNET_BETA_URL } from '@utils/cluster';
import { PROGRAM_NAMES } from '@utils/programs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { swrWrapper, waitForHook } from '@/app/__tests__/swr-hook';

import { parseProgramLogs } from '../parse-program-logs';
import { useInstructionLogRows } from '../use-instruction-log-rows';

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.stubGlobal('fetch', mocks.fetch);
vi.mock('@providers/cluster', () => ({ useCluster: () => selection }));

let selection = { cluster: Cluster.Mainnet, url: MAINNET_BETA_URL };
const VOTING = 'AXcxp15oz1L4YYtqZo6Qt6EkUj1jtLR6wXYqaJvn4oye';
const JUPITER = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const MARINADE = 'MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD';
const BISON = 'BiSoNHVpsVZW2F7rx2eQ59yQwKxzU5NvBcmKshCSUypi';

const IDL_BY_PROGRAM: Record<string, unknown> = {
    [JUPITER]: idl('jupiter'),
    [MARINADE]: idl('marinade'),
};

describe('useInstructionLogRows', () => {
    beforeEach(() => {
        mocks.fetch.mockImplementation((u: string) => {
            const programAddress = new URL(u, 'http://localhost').searchParams.get('programAddress') ?? '';
            return Promise.resolve({
                json: async () => ({ idls: { anchor: IDL_BY_PROGRAM[programAddress] } }),
                ok: true,
            });
        });
    });
    afterEach(() => {
        selection = { cluster: Cluster.Mainnet, url: MAINNET_BETA_URL };
        vi.clearAllMocks();
    });

    it('should name an inner program from its IDL when the registry has no name for it', async () => {
        const { result } = render([
            `Program ${VOTING} invoke [1]`,
            `Program ${MARINADE} invoke [2]`,
            `Program ${JUPITER} invoke [3]`,
            `Program ${JUPITER} success`,
            `Program ${MARINADE} success`,
            `Program ${VOTING} success`,
        ]);

        await waitForHook(() => expect(invokedLines(result.current)).toContain('Program invoked: Jupiter'));
    });

    it('should keep the registry name of an inner program that also has an IDL', async () => {
        const { result } = render([
            `Program ${VOTING} invoke [1]`,
            `Program ${MARINADE} invoke [2]`,
            `Program ${MARINADE} success`,
            `Program ${JUPITER} invoke [2]`,
            `Program ${JUPITER} success`,
            `Program ${VOTING} success`,
        ]);

        await waitForHook(() => expect(invokedLines(result.current)).toContain('Program invoked: Jupiter'));
        expect(invokedLines(result.current)).toContain(`Program invoked: ${PROGRAM_NAMES.MARINADE}`);
    });

    it('should name an inner program from its IDL when the registry names it on another cluster only', async () => {
        selection = { cluster: Cluster.Devnet, url: DEVNET_URL };
        const { result } = render([
            `Program ${VOTING} invoke [1]`,
            `Program ${MARINADE} invoke [2]`,
            `Program ${MARINADE} success`,
            `Program ${VOTING} success`,
        ]);

        await waitForHook(() => expect(invokedLines(result.current)).toEqual(['Program invoked: Marinade']));
    });

    it('should show an inner program that has no IDL before any IDL loads', async () => {
        const { result } = render([
            `Program ${VOTING} invoke [1]`,
            `Program ${BISON} invoke [2]`,
            `Program ${BISON} success`,
            `Program ${VOTING} success`,
        ]);

        expect(invokedLines(result.current)).toEqual([`Program invoked: Unknown Program (${BISON})`]);
        // The IDL answer lands after the assertion; waiting lets its update run inside act.
        await waitForHook(() => expect(mocks.fetch).toHaveBeenCalled());
    });
});

function render(lines: string[]) {
    const logs = parseProgramLogs(lines);
    return renderHook(() => useInstructionLogRows({ error: undefined, instructions: undefined, logs }), {
        wrapper: swrWrapper({ dedupingInterval: 0, shouldRetryOnError: false }),
    });
}

function invokedLines(rows: ReturnType<typeof useInstructionLogRows>): string[] {
    return (rows ?? [])
        .flatMap(row => row.lines.map(line => line.text))
        .filter(text => text.startsWith('Program invoked'));
}

function idl(name: string) {
    return { instructions: [], metadata: { name, spec: '0.1.0' } };
}
