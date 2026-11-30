import 'client-only';

import type { LogRow } from '@entities/program-logs';
import { useInstructionLogRows } from '@entities/program-logs/client';
import type { NamedInstruction } from '@entities/transaction-data';

import type { SimulationResult } from '../lib/simulate-transaction';

export function useSimulationLogRows(
    result: SimulationResult | undefined,
    instructions: readonly NamedInstruction[],
): LogRow[] | undefined {
    const logs = result?.logs;
    const error = result?.instructionError;
    const hasRows = logs !== undefined && (logs.invocations.length > 0 || error !== undefined);

    return useInstructionLogRows({ error, instructions, logs: hasRows ? logs : undefined });
}
