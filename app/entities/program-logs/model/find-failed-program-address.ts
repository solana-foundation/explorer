import { type AnchorErrorLog, parseAnchorErrorLog } from './parse-anchor-error-log';
import type { Invocation, ParsedProgramLogs } from './parse-program-logs';

export function findFailedProgramAddress(logs: ParsedProgramLogs): string | undefined {
    return findFailedInvocation(logs)?.programAddress;
}

/** Reads the failed invocation only, because a program that succeeds can log an AnchorError with the same code. */
export function findFailedAnchorError(logs: ParsedProgramLogs, code: number): AnchorErrorLog | undefined {
    return findFailedInvocation(logs)
        ?.entries.map(entry => (entry.kind === 'log' ? parseAnchorErrorLog(`Program log: ${entry.text}`) : undefined))
        .find(error => error?.code === code);
}

function findFailedInvocation({ invocations }: ParsedProgramLogs): Invocation | undefined {
    for (const invocation of invocations) {
        const failed = findFirstFailedInvocation(invocation);
        if (failed) return failed;
    }
    return undefined;
}

function findFirstFailedInvocation(invocation: Invocation): Invocation | undefined {
    for (const entry of invocation.entries) {
        if (entry.kind === 'failed') return invocation;
        if (entry.kind !== 'invocation') continue;

        const failed = findFirstFailedInvocation(entry.invocation);
        if (failed) return failed;
    }
    return undefined;
}
