import type { TransactionError } from '@solana/web3.js';
import { getTransactionInstructionError } from '@utils/program-err';

import type { ResultLogs } from './types';

export function toResultLogs(raw: string[], error: TransactionError | null | undefined): ResultLogs {
    return { error: getTransactionInstructionError(error), raw };
}
