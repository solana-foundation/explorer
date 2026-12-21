import { getTransactionInstructionError, type SupportedTransactionError } from '@utils/program-err';

type LogsMeta = { err: SupportedTransactionError | null; logMessages?: readonly string[] | null };

/** True when the RPC returned logs, or none because an instruction failed before logging; that error is the only row. */
export function shouldShowProgramLogs(meta: LogsMeta | null | undefined): boolean {
    const logMessages = meta?.logMessages;
    if (!logMessages) return false;
    return logMessages.length > 0 || getTransactionInstructionError(meta.err) !== undefined;
}
