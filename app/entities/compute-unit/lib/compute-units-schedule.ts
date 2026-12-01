import {
    getReservedComputeUnits as getPackageReservedComputeUnits,
    MAX_COMPUTE_UNITS,
    readComputeUnitLimitFromInstruction,
} from '@explorer/parsers/programs/compute-budget';
import {
    getRequestedComputeUnits as getPackageRequestedComputeUnits,
    type ParsedTransaction,
    type RequestedComputeUnits,
} from '@explorer/parsers/transaction';
import { type Address, address, getBase58Encoder } from '@solana/kit';
import type { ParsedInstruction, PartiallyDecodedInstruction } from '@solana/web3.js';
import { type Cluster, clusterSlug } from '@utils/cluster';

const BASE58_ENCODER = getBase58Encoder();

/** `Uses the app's `Cluster` enum and a string program id, so callers do not need to perform any conversions themselves. */
export function getReservedComputeUnits({
    programId,
    epoch,
    cluster,
}: {
    programId: string;
    epoch?: bigint | undefined;
    cluster: Cluster;
}): number {
    return getPackageReservedComputeUnits({
        cluster: clusterSlug(cluster),
        epoch,
        // A cast, not address(): doesn't need validating, and a throw would break render for no gain.
        programAddress: programId as Address,
    });
}

/** Maps the app's `Cluster` enum to the package's `ScheduleCluster` in one place. */
export function getRequestedComputeUnits(
    transaction: ParsedTransaction,
    { cluster, epoch }: { cluster: Cluster; epoch: bigint | undefined },
): RequestedComputeUnits {
    return getPackageRequestedComputeUnits(transaction, { cluster: clusterSlug(cluster), epoch });
}

/**
 * Estimates requested compute units for a web3.js parsed transaction.
 * Checks for compute budget instructions and extracts the units if available.
 */
export function estimateRequestedComputeUnitsForParsedTransaction(
    parsedTransaction: {
        message: {
            instructions: Array<ParsedInstruction | PartiallyDecodedInstruction>;
        };
    },
    epoch: bigint | undefined,
    cluster: Cluster,
): number {
    let totalReservedUnits = 0;
    for (const instruction of parsedTransaction.message.instructions) {
        // For partially decoded instructions, we need the raw data
        if ('data' in instruction && typeof instruction.data === 'string') {
            const requestedUnits = readComputeUnitLimitFromInstruction({
                data: new Uint8Array(BASE58_ENCODER.encode(instruction.data)),
                programAddress: address(instruction.programId.toBase58()),
            });

            if (requestedUnits !== undefined) {
                totalReservedUnits = requestedUnits;
                break;
            }
        }
        const reservedUnits = getReservedComputeUnits({
            cluster,
            epoch,
            programId: instruction.programId.toBase58(),
        });
        totalReservedUnits += reservedUnits;
    }

    return Math.min(totalReservedUnits, MAX_COMPUTE_UNITS);
}
