import type { Invocation, ParsedProgramLogs } from './parse-program-logs';

export function findFailedProgramAddress({ invocations }: ParsedProgramLogs): string | undefined {
    for (const invocation of invocations) {
        const failed = findFirstFailedInvocation(invocation);
        if (failed) return failed.programAddress;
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
