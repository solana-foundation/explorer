'use client';

import { abbreviateAddress } from '@components/shared/address';
import { useCluster } from '@entities/cluster/@x/instruction-intent';
import { buildProgramIdlNames, useProgramIdls } from '@entities/idl/@x/instruction-intent';
import { programLabel } from '@utils/tx';
import { type ReactNode, useMemo } from 'react';

import { useInstructionIntent } from '../model/use-instruction-intent';
import { BaseInstructionIntentListItem } from './BaseInstructionIntentListItem';
import type { InstructionIntentListEntry } from './InstructionIntentList';

export function InstructionIntentListItem({
    index,
    programId,
    ixFetchResult,
}: InstructionIntentListEntry & { index: number }): ReactNode {
    const { cluster, url } = useCluster();
    const { idls } = useProgramIdls(programId, url, cluster);
    const intent = useInstructionIntent({ enabled: true, ixFetchResult, programId });
    const idlNames = useMemo(() => {
        try {
            return buildProgramIdlNames(idls?.map(({ idl }) => idl) ?? [], programId);
        } catch {
            // A published IDL is untrusted, and a malformed one throws while its names are read
            return undefined;
        }
    }, [idls, programId]);
    const programName =
        programLabel(programId, cluster) ??
        idlNames?.programName ??
        `Unknown Program (${abbreviateAddress(programId, { head: 5, tail: 5 })})`;

    const instructionName =
        ixFetchResult.status === 'success'
            ? idlNames?.resolveInstructionName?.(ixFetchResult.instruction.data)
            : undefined;

    return (
        <BaseInstructionIntentListItem
            index={index}
            intent={intent}
            programName={programName}
            instructionName={instructionName}
        />
    );
}
