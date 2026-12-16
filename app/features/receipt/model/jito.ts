import type { TransferCandidate } from '@entities/transfer-instruction';
import { validate } from 'superstruct';

import { DEFAULT_JITO_ACCOUNTS } from './const';
import { SystemTransferInstructionSchema } from './schemas';
import { isParsedInstruction } from './types';

export function isJitoTransfer(instruction: TransferCandidate): boolean {
    if (!isParsedInstruction(instruction)) return false;
    const [err, validated] = validate(instruction, SystemTransferInstructionSchema, { coerce: true });
    if (err) return false;
    const accountsSet = new Set(getJitoAccounts());
    return accountsSet.has(validated.parsed.info.destination);
}

function getJitoAccounts(): string[] {
    const raw = process.env.NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS;
    if (raw === undefined || raw === '') return DEFAULT_JITO_ACCOUNTS;
    const list = raw
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
    return list.length > 0 ? list : DEFAULT_JITO_ACCOUNTS;
}
