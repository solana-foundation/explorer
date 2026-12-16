import {
    collectTransferInstructions,
    isRentFundingProgram,
    isSolTransferInstruction,
    type LocatedInstruction,
    type SolTransferInstruction,
    type TransferCandidate,
} from '@entities/transfer-instruction';
import { invariant } from '@shared/lib/invariant';
import { validate } from 'superstruct';

import { Logger } from '@/app/shared/lib/logger';

import { isJitoTransfer } from './jito';
import { SolTransferPayload } from './schemas';
import type { ReceiptSol, ReceiptSourceData, Transfer } from './types';

type SolTransferSource = Pick<ReceiptSourceData, 'blockTime' | 'fee' | 'innerInstructions' | 'instructions' | 'memo'>;

export function createSolTransferReceipt(source: SolTransferSource): ReceiptSol | undefined {
    const located = getSolTransferInstructions(source);
    const primary = located[0];
    if (!primary) return undefined;

    const raw = extractSolTransferPayload(source, primary.instruction);

    const [err, validated] = validate(raw, SolTransferPayload, { coerce: true });
    if (err) {
        Logger.error(err, { innerIndex: primary.innerIndex, topLevelIndex: primary.topLevelIndex });
        return undefined;
    }

    let transfers: Transfer<number>[] | undefined;
    if (located.length > 1) {
        const validatedTransfers = buildTransfers(source, located);
        if (!validatedTransfers) return undefined;
        transfers = validatedTransfers;
    }

    const total = transfers ? transfers.reduce((sum, t) => sum + t.total, 0) : validated.total;

    return {
        ...validated,
        memo: raw.memo,
        total,
        transfers,
        type: 'sol',
    };
}

function getSolTransferInstructions(source: SolTransferSource): LocatedInstruction<SolTransferInstruction>[] {
    const collected = collectTransferInstructions(
        source,
        (ix: TransferCandidate): ix is SolTransferInstruction => isSolTransferInstruction(ix) && !isJitoTransfer(ix),
    );
    // Drop inner System.transfers whose parent top-level instruction is a known rent-funding
    // program (e.g. ATA Create): those are bookkeeping CPIs, not user-intended payments.
    return collected.filter(({ innerIndex, topLevelIndex }) => {
        if (innerIndex === undefined) return true;
        const parent = source.instructions.at(topLevelIndex);
        invariant(parent, `missing top-level instruction at index ${topLevelIndex}`);
        return !isRentFundingProgram(parent.programAddress);
    });
}

function buildTransfers(
    source: SolTransferSource,
    located: LocatedInstruction<SolTransferInstruction>[],
): Transfer<number>[] | undefined {
    const result: Transfer<number>[] = [];
    for (const { instruction, innerIndex, topLevelIndex } of located) {
        const payload = extractSolTransferPayload(source, instruction);
        const [err, v] = validate(payload, SolTransferPayload, { coerce: true });
        if (err) {
            Logger.error(err, { innerIndex, topLevelIndex });
            return undefined;
        }
        result.push({ receiver: v.receiver, sender: v.sender, total: v.total });
    }
    return result;
}

function extractSolTransferPayload(source: SolTransferSource, instruction: SolTransferInstruction) {
    const { info } = instruction.parsed;
    return {
        date: source.blockTime,
        fee: source.fee,
        memo: source.memo,
        receiver: info.destination,
        sender: info.source,
        total: info.lamports,
    };
}
