// @vitest-environment jsdom

import { PublicKey } from '@solana/web3.js';
import { renderHook } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { useProgramIdlNames } = vi.hoisted(() => ({ useProgramIdlNames: vi.fn() }));
vi.mock('@entities/idl/@x/transaction-data', () => ({ useProgramIdlNames }));
vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: Cluster.Mainnet, url: MAINNET_URL }) }));

import type { InstructionSummary, NamedInstruction } from '../../lib/types';
import { useResolvedInstructionNames, useResolvedSummaryNames } from '../use-resolved-instruction-names';

const MAINNET_URL = 'https://api.mainnet-beta.solana.com';
const SYSTEM_PROGRAM = '11111111111111111111111111111111';
// Two programs the explorer has no name table entry for, so only a resolver can name them.
const JUPITER = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const WHIRLPOOL = 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc';

// No IDLs by default; the tests that need them override this.
beforeEach(() => useProgramIdlNames.mockReturnValue({ idlNames: new Map(), settled: true }));
afterEach(() => vi.clearAllMocks());

describe('useResolvedInstructionNames', () => {
    it('should name an instruction from the IDL resolver map and drop its nameLookup', () => {
        useProgramIdlNames.mockReturnValue({
            idlNames: new Map([[JUPITER, { programName: 'Voting', resolveInstructionName: () => 'Vote' }]]),
            settled: true,
        });

        const { result } = renderHook(() => useResolvedInstructionNames([unnamed(JUPITER, 1)]));

        expect(result.current[0]).toMatchObject({ name: 'Vote', programName: 'Voting' });
        expect(result.current[0]).not.toHaveProperty('nameLookup');
    });

    it('should preserve row count and order, named rows included', () => {
        const rows = [unnamed(JUPITER, 1), named('Transfer'), unnamed(WHIRLPOOL, 1)];

        const { result } = renderHook(() => useResolvedInstructionNames(rows));

        expect(result.current).toHaveLength(3);
        expect(result.current[1]).toMatchObject({ name: 'Transfer', programName: 'System Program' });
    });

    it('should fetch IDLs only for the programs of rows that are still unnamed', () => {
        renderHook(() => useResolvedInstructionNames([unnamed(JUPITER, 1), named('Transfer'), unnamed(WHIRLPOOL, 1)]));

        expect(useProgramIdlNames).toHaveBeenCalledWith([JUPITER, WHIRLPOOL], Cluster.Mainnet, MAINNET_URL);
    });
});

describe('useResolvedSummaryNames', () => {
    it('should return undefined while the transaction is still loading', () => {
        const { result } = renderHook(() => useResolvedSummaryNames(undefined));

        expect(result.current).toBeUndefined();
        expect(useProgramIdlNames).toHaveBeenCalledWith([], Cluster.Mainnet, MAINNET_URL);
    });

    it('should replace the sentinel and drop nameLookup once a row is named', () => {
        useProgramIdlNames.mockReturnValue({
            idlNames: new Map([[JUPITER, { programName: 'Voting', resolveInstructionName: () => 'Vote' }]]),
            settled: true,
        });

        const { result } = renderHook(() => useResolvedSummaryNames([unnamedSummary(JUPITER, 1)]));

        expect(result.current).toEqual([{ name: 'Vote', programName: 'Voting' }]);
    });

    it('should fetch IDLs only for the programs of rows that are still unnamed', () => {
        renderHook(() =>
            useResolvedSummaryNames([unnamedSummary(JUPITER, 1), { name: 'Transfer', programName: 'System Program' }]),
        );

        expect(useProgramIdlNames).toHaveBeenCalledWith([JUPITER], Cluster.Mainnet, MAINNET_URL);
    });
});

function unnamed(programId: string, disc: number): NamedInstruction {
    return {
        data: undefined,
        name: undefined,
        nameLookup: { data: Uint8Array.from([disc]), programId },
        programId: new PublicKey(programId),
        programName: undefined,
    };
}

function named(name: string): NamedInstruction {
    return { data: undefined, name, programId: new PublicKey(SYSTEM_PROGRAM), programName: 'System Program' };
}

function unnamedSummary(programId: string, disc: number): InstructionSummary {
    return {
        name: 'Unknown Instruction',
        nameLookup: { data: Uint8Array.from([disc]), programId },
        programName: 'Unknown Program',
    };
}
