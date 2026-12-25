import { findIdlError } from '@entities/idl';
import type { TransactionError } from '@solana/web3.js';

import { getTransactionInstructionError, parseInstructionError } from '@/app/utils/program-err';

import type { BaseIdl } from '../unified-program';

export function formatTransactionError(err: TransactionError, idlErrors: BaseIdl['errors'] | undefined): string {
    const programError = getTransactionInstructionError(err);
    if (programError) {
        const instructionNum = programError.index + 1;
        const cause = parseInstructionError(err)?.cause;
        const customCode = cause?.kind === 'custom' ? cause.code : undefined;
        const idlError = customCode !== undefined ? findIdlError(idlErrors, customCode) : undefined;
        const errorMessage = idlError ? `"${idlError.name}" (code:${customCode})` : programError.message;
        return `Instruction #${instructionNum} got ${errorMessage}. See logs for details`;
    }
    return `Transaction failed: "${JSON.stringify(err)}". See logs for details`;
}
