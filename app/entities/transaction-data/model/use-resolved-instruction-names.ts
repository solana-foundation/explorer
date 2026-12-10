'use client';

import { type ProgramIdlNames, useProgramIdlNames } from '@entities/idl/@x/transaction-data';
import { useCluster } from '@providers/cluster';
import type { Cluster } from '@utils/cluster';
import { useMemo } from 'react';

import { toNamedInstruction } from '../lib/instruction-summary';
import { applyNameSources, applyNameSourcesToSummaries } from '../lib/name-sources';
import type { InstructionNameLookup, InstructionSummary, NamedInstruction } from '../lib/types';
import type { TransactionWithMeta } from './types';

export function useTransactionInstructionNames(
    transactionWithMeta: TransactionWithMeta | null | undefined,
): NamedInstruction[] {
    const { cluster } = useCluster();
    const rows = useMemo(
        () => transactionWithMeta?.transaction.message.instructions.map(ix => toNamedInstruction(cluster, ix)) ?? [],
        [cluster, transactionWithMeta],
    );

    return useResolvedInstructionNames(rows);
}

export function useResolvedInstructionNames(instructions: readonly NamedInstruction[]): NamedInstruction[] {
    const { cluster, idlNames } = useIdlNames(instructions);

    return useMemo(
        () =>
            instructions.map(row => ({
                ...applyNameSources({ cluster, idlNames, names: row }),
                data: row.data,
                programId: row.programId,
            })),
        [cluster, instructions, idlNames],
    );
}

/**
 * `useResolvedInstructionNames` for summary rows. `undefined` passes through, so a caller can hand over
 * a still-loading transaction.
 * @param summaries - Summary rows for one signature, names still at their sentinels
 */
export function useResolvedSummaryNames(
    summaries: readonly InstructionSummary[] | undefined,
): readonly InstructionSummary[] | undefined {
    const { cluster, idlNames } = useIdlNames(summaries ?? NO_ROWS);

    return useMemo(
        () => (summaries === undefined ? undefined : applyNameSourcesToSummaries({ cluster, idlNames, summaries })),
        [cluster, summaries, idlNames],
    );
}

// Stable identity, so absent rows do not recompute `programIds` every render.
const NO_ROWS: readonly { nameLookup?: InstructionNameLookup }[] = [];

/**
 * IDL names for the programs in `rows`, fetched once for the whole set, and the cluster they come from.
 * A row still carrying a `nameLookup` is a row still unnamed, so those are the only programs worth
 * fetching — and reading only that field is why summary rows and named instructions both fit.
 */
function useIdlNames(rows: readonly { nameLookup?: InstructionNameLookup }[]): {
    cluster: Cluster;
    idlNames: Map<string, ProgramIdlNames>;
} {
    const { cluster, url } = useCluster();

    const programIds = useMemo(
        () => rows.flatMap(({ nameLookup }) => (nameLookup ? [nameLookup.programId] : [])),
        [rows],
    );

    return { cluster, idlNames: useProgramIdlNames(programIds, cluster, url) };
}
