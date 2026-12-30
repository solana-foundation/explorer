import { useProgramIdlNames } from '@entities/idl/@x/program-logs';
import { useCluster } from '@providers/cluster';
import type { Cluster } from '@utils/cluster';
import type { ProgramError } from '@utils/program-err';
import { programLabel } from '@utils/tx';
import { useMemo } from 'react';

import { type ParsedProgramLogs, toInnerInvocations } from './parse-program-logs';
import { type LogRow, toInstructionLogRows } from './to-log-rows';

export function useInstructionLogRows({
    error,
    instructions,
    logs,
}: {
    error: ProgramError | undefined;
    instructions: readonly { programId: { toBase58(): string } }[] | undefined;
    logs: ParsedProgramLogs | undefined;
}): LogRow[] | undefined {
    const { cluster, url } = useCluster();
    const unlabeledPrograms = useMemo(() => (logs ? unlabeledInnerPrograms(logs, cluster) : []), [logs, cluster]);
    const { idlNames } = useProgramIdlNames(unlabeledPrograms, cluster, url);

    return useMemo(() => {
        if (!logs) return undefined;

        const idlProgramNames = new Map<string, string>();
        for (const [address, { programName }] of idlNames) {
            if (programName) idlProgramNames.set(address, programName);
        }
        return toInstructionLogRows({ cluster, error, idlProgramNames, instructions, logs });
    }, [cluster, error, idlNames, instructions, logs]);
}

function unlabeledInnerPrograms(logs: ParsedProgramLogs, cluster: Cluster): string[] {
    const addresses = logs.invocations.flatMap(toInnerInvocations).map(({ programAddress }) => programAddress);
    return [...new Set(addresses)].filter(address => programLabel(address, cluster) === undefined);
}
