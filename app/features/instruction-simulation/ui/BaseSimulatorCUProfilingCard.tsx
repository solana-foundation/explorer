import { BaseCUProfilingCard, toInstructionCUData, type TransactionOutcome } from '@entities/compute-unit';
import type { ParsedProgramLogs } from '@entities/program-logs';
import type { NamedInstruction } from '@entities/transaction-data';
import { toKitAddress } from '@shared/lib/web3js-compat';
import { useMemo } from 'react';

type BaseSimulatorCUProfilingCardProps = {
    /** One row per instruction, in `compiledInstructions` order — see useSimulationInstructionNames. */
    instructions: NamedInstruction[];
    logs: ParsedProgramLogs;
    outcome: TransactionOutcome;
    unitsConsumed?: number | undefined;
    /**
     * Render only the chart + legend body, without the built-in card chrome/header, so a caller can supply
     * its own section header (e.g. the inspector's header-outside layout). Defaults to false.
     */
    headerless?: boolean;
};

export function BaseSimulatorCUProfilingCard({
    instructions,
    logs,
    outcome,
    unitsConsumed,
    headerless = false,
}: BaseSimulatorCUProfilingCardProps) {
    const instructionsForCU = useMemo(
        () =>
            toInstructionCUData({
                instructions: instructions.map(({ programId, ...rest }) => ({
                    ...rest,
                    programId: toKitAddress(programId),
                })),
                logs,
                outcome,
            }),
        [instructions, logs, outcome],
    );

    return (
        <BaseCUProfilingCard instructions={instructionsForCU} unitsConsumed={unitsConsumed} headerless={headerless} />
    );
}
