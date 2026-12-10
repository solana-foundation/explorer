import 'client-only';

import type { LogRow } from '@entities/program-logs';
import { useInstructionLogRows } from '@entities/program-logs/client';

import type { SimulationResult } from '../lib/simulate-transaction';
import type { SimulationInstructionNames } from './use-simulation-instruction-names';

export function useSimulationLogRows(
    result: SimulationResult | undefined,
    { instructions, unresolvable }: SimulationInstructionNames,
): LogRow[] | undefined {
    const logs = result?.logs;
    const error = result?.instructionError;
    const hasRows = logs !== undefined && (logs.invocations.length > 0 || error !== undefined);

    return useInstructionLogRows({
        error,
        instructions: unresolvable ? undefined : instructions,
        logs: hasRows ? logs : undefined,
    });
}
