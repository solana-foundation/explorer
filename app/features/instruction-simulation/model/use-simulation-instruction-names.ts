import { type NamedInstruction, resolveNamesFromData } from '@entities/transaction-data';
import { useResolvedInstructionNames } from '@entities/transaction-data/client';
import type { ParsedTransaction, RawInstruction } from '@explorer/parsers/transaction';
import { useCluster } from '@providers/cluster';
import type { Cluster } from '@utils/cluster';
import { useMemo } from 'react';

import { toLegacyPublicKey } from '@/app/shared/lib/web3js-compat';

/**
 * One named row per simulated instruction.
 * A simulated message has no RPC-parsed form, so names come from instruction data and IDLs.
 * Names resolve here, not in the card, so the card stays props-driven.
 */
export function useSimulationInstructionNames(
    transaction: ParsedTransaction<RawInstruction> | undefined,
): NamedInstruction[] {
    const { cluster } = useCluster();
    const rows = useMemo(
        () => transaction?.instructions.map(instruction => toNamedInstruction(cluster, instruction)) ?? [],
        [cluster, transaction],
    );
    return useResolvedInstructionNames(rows);
}

function toNamedInstruction(cluster: Cluster, instruction: RawInstruction): NamedInstruction {
    const programId = toLegacyPublicKey(instruction.programAddress);
    return {
        ...resolveNamesFromData({ cluster, data: instruction.data, programId }),
        data: instruction.data,
        programId,
    };
}
