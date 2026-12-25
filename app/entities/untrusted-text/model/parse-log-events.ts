import {
    type Invocation,
    type InvocationEntry,
    parseAnchorErrorLog,
    parseProgramLogs,
} from '@entities/program-logs/@x/untrusted-text';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import { TOKEN_2022_PROGRAM_ADDRESS } from '@solana-program/token-2022';

import { parseName } from './parse-name';

/** What the logs state about a failure. `unrecognised` marks sender text and does not hold it. */
export type LogEvent =
    | { kind: 'failed'; program: string; cause: LoggedFailureCause }
    | { kind: 'anchor-error'; program: string; name: string; code: number }
    | { kind: 'known-error'; program: string; message: KnownMessage }
    | { kind: 'unrecognised'; program: string };

type LoggedFailureCause = { kind: 'custom'; code: number } | { kind: 'compute-budget' } | { kind: 'other' };

type KnownMessage = (typeof TOKEN_MESSAGES)[number] | typeof INSUFFICIENT_LAMPORTS;

/** Returns the events of the failed invocations only, so the logs of a successful transaction give none. */
export function parseLogEvents(lines: readonly string[]): LogEvent[] {
    return parseProgramLogs(lines).invocations.flatMap(toEvents);
}

const INSUFFICIENT_LAMPORTS = 'insufficient lamports';
const TOKEN_MESSAGES = ['insufficient funds', 'owner does not match', 'Account is frozen', 'Invalid Mint'] as const;
const TOKEN_PROGRAMS: readonly string[] = [TOKEN_PROGRAM_ADDRESS, TOKEN_2022_PROGRAM_ADDRESS];
const COMPUTE_BUDGET_FAILURES = ['exceeded CUs meter', 'Computational budget exceeded'];

const CUSTOM_ERROR_PREFIX = 'custom program error: ';
const SYSTEM_TRANSFER_ERROR_PREFIX = 'Transfer: insufficient lamports ';

function toEvents({ entries, programAddress }: Invocation): LogEvent[] {
    const hasFailed = entries.some(entry => entry.kind === 'failed');
    const events = entries.flatMap(entry => {
        if (entry.kind === 'invocation') return toEvents(entry.invocation).map(event => ({ event, isOwn: false }));
        const own = hasFailed && programAddress !== undefined ? toEvent(programAddress, entry) : [];
        return own.map(event => ({ event, isOwn: true }));
    });
    // Anchor logs one error, just before the failure. Each other line in its format is text that the program wrote.
    const isAnchorError = ({ event, isOwn }: (typeof events)[number]) => isOwn && event.kind === 'anchor-error';
    const last = events.findLastIndex(isAnchorError);
    return events.filter((entry, index) => index === last || !isAnchorError(entry)).map(({ event }) => event);
}

function toEvent(program: string, entry: Exclude<InvocationEntry, { kind: 'invocation' }>): LogEvent[] {
    switch (entry.kind) {
        case 'failed':
            return [{ cause: toCause(entry.text), kind: 'failed', program }];
        case 'log':
            return [toLoggedEvent(program, entry.text)];
        // The runtime writes this line without the `Program log: ` prefix, so a program cannot forge it.
        case 'text':
            return entry.text.startsWith(SYSTEM_TRANSFER_ERROR_PREFIX)
                ? [{ kind: 'known-error', message: INSUFFICIENT_LAMPORTS, program }]
                : [{ kind: 'unrecognised', program }];
        case 'consumed':
        case 'data':
        case 'error':
        case 'success':
            return [];
    }
}

function toLoggedEvent(program: string, text: string): LogEvent {
    const anchorError = parseAnchorErrorLog(`Program log: ${text}`);
    const name = anchorError && parseName(anchorError.name);
    if (anchorError && name !== undefined) return { code: anchorError.code, kind: 'anchor-error', name, program };

    const message = TOKEN_PROGRAMS.includes(program) && TOKEN_MESSAGES.find(known => text === `Error: ${known}`);
    return message ? { kind: 'known-error', message, program } : { kind: 'unrecognised', program };
}

function toCause(text: string): LoggedFailureCause {
    const code = text.startsWith(CUSTOM_ERROR_PREFIX) ? Number(text.slice(CUSTOM_ERROR_PREFIX.length)) : Number.NaN;
    if (Number.isSafeInteger(code)) return { code, kind: 'custom' };
    return { kind: COMPUTE_BUDGET_FAILURES.some(start => text.startsWith(start)) ? 'compute-budget' : 'other' };
}
