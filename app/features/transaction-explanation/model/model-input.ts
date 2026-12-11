import { findFailedProgramAddress, parseProgramLogs } from '@entities/program-logs';
import type { BalanceChange, InspectedTransaction, TransactionInstructionEntry } from '@explorer/entity-inspector';
import { getBase58Encoder, isAddress } from '@solana/kit';
import { SUPPORTED_MEMO_PROGRAM_ADDRESSES } from '@solana-program/memo';
import { parseInstructionError } from '@utils/program-err';

import type { Amount, ParseContext } from './explanation';

type InstructionEntry = Omit<TransactionInstructionEntry, 'inner_instructions'>;

const MEMO_PROGRAMS = new Set<string>(SUPPORTED_MEMO_PROGRAM_ADDRESSES);
// eslint-disable-next-line no-restricted-syntax -- finds each address inside free text such as a log line
const BASE58_RUN = /(?<![A-Za-z0-9])[1-9A-HJ-NP-Za-km-z]{32,44}(?![A-Za-z0-9])/g;

/** The mints whose symbols the label list can hold. */
export function getMints({ balanceChanges }: InspectedTransaction): string[] {
    return [...new Set(balanceChanges.flatMap(change => (change.asset === 'token' ? [change.mint] : [])))];
}

/** The custom error code of a failed transaction and the program that returned it, when the logs name the program. */
export function findCustomError({
    payload: { entity },
}: InspectedTransaction): { code: number; programAddress: string } | undefined {
    const cause = parseInstructionError(entity.error)?.cause;
    const programAddress = findFailedProgramAddress(parseProgramLogs(entity.log_messages ?? []));
    return cause?.kind === 'custom' && programAddress ? { code: cause.code, programAddress } : undefined;
}

/**
 * The JSON the model reads, and the lists its references point into. `input` is `undefined` when the
 * transaction is over `maxBytes` even without its logs.
 */
export function buildModelInput(
    { balanceChanges, payload: { entity } }: InspectedTransaction,
    {
        errorName,
        getLabel,
        maxBytes,
    }: { errorName: string | undefined; getLabel: (address: string) => string | undefined; maxBytes: number },
): { input: string | undefined; context: ParseContext } {
    const accounts = entity.accounts.map(account => account.address);
    const amounts: Amount[] = [];
    const instructionError = parseInstructionError(entity.error);

    const toAccountReference = (address: string): string => {
        const known = accounts.indexOf(address);
        return `@a${known === -1 ? accounts.push(address) - 1 : known}`;
    };
    const replaceAddresses = (text: string): string =>
        text.replaceAll(BASE58_RUN, run => (isAddress(run) ? toAccountReference(run) : run));
    // The sender writes the logs. An address that only a log holds gets no index, so the card cannot show it.
    const replaceLogAddresses = (text: string): string =>
        text.replaceAll(BASE58_RUN, run =>
            isAddress(run) ? (accounts.includes(run) ? toAccountReference(run) : '@unknown') : run,
        );
    const toAmountReference = (amount: Amount): string => `@m${amounts.push(amount) - 1}`;
    const decodedProgramNames = new Map<string, string>();

    const toInstruction = (instruction: InstructionEntry): Record<string, unknown> => {
        const base = {
            accounts: instruction.accounts.map(toAccountReference),
            program: toAccountReference(instruction.program_id),
        };
        if (instruction.decoded?.program !== undefined) {
            decodedProgramNames.set(instruction.program_id, instruction.decoded.program);
        }
        if (MEMO_PROGRAMS.has(instruction.program_id)) {
            return { ...base, memo_bytes: getBase58Encoder().encode(instruction.data).length };
        }
        if (!instruction.decoded) return base;
        const { accounts: roles, ui_amount: uiAmount, info, type } = instruction.decoded;
        const mint = roles?.['mint'];
        return {
            ...base,
            info: mapStrings(info, replaceAddresses),
            type,
            ...(roles ? { roles: mapStrings(roles, replaceAddresses) } : {}),
            ...(uiAmount !== undefined && mint
                ? { amount: toAmountReference({ amount: uiAmount, asset: 'token', mint }) }
                : {}),
        };
    };

    const withoutLogs = {
        balance_changes: balanceChanges.map(change => ({
            account: toAccountReference(change.account),
            amount: toAmountReference(toAmount(change)),
            change: change.delta.startsWith('-') ? 'decrease' : 'increase',
            ...(change.asset === 'token'
                ? {
                      mint: toAccountReference(change.mint),
                      ...(change.owner ? { owner: toAccountReference(change.owner) } : {}),
                  }
                : { asset: 'SOL' }),
        })),
        error: mapStrings(entity.error, replaceAddresses),
        ...(errorName ? { error_name: errorName } : {}),
        ...(instructionError ? { failed_instruction: instructionError.index + 1 } : {}),
        instructions: entity.instructions.map((instruction, index) => ({
            number: index + 1,
            ...toInstruction(instruction),
            inner: instruction.inner_instructions.map(toInstruction),
        })),
        signers: entity.signers.map(toAccountReference),
        status: entity.status,
    };
    const logs = toModelLogs(entity.log_messages ?? []).map(replaceLogAddresses);

    // The card shows the explorer's name for a program, so the model reads that name when one exists.
    const labels = new Map(
        accounts.flatMap((address, index) => {
            const label = getLabel(address) ?? decodedProgramNames.get(address);
            return label ? [[`@a${index}`, label] as const] : [];
        }),
    );
    const context: ParseContext = {
        accounts,
        amounts,
        customErrorCode: instructionError?.cause.kind === 'custom' ? instructionError.cause.code : undefined,
        failed: entity.status === 'failed',
        instructionCount: entity.instructions.length,
        labels: [...labels.values(), ...(errorName ? [errorName] : [])],
    };

    const inputs = [{ ...withoutLogs, logs }, withoutLogs].map(value =>
        JSON.stringify(
            { ...value, amounts: amounts.map(toAmountText), labels: Object.fromEntries(labels) },
            // The RPC client decodes a large integer field as a bigint, and JSON has no bigint.
            (_key, field: unknown) => (typeof field === 'bigint' ? field.toString() : field),
        ),
    );
    return { context, input: inputs.find(input => new TextEncoder().encode(input).length <= maxBytes) };
}

function toAmount(change: BalanceChange): Amount {
    const amount = change.delta.startsWith('-') ? change.delta.slice(1) : change.delta;
    return change.asset === 'sol' ? { amount, asset: 'sol' } : { amount, asset: 'token', mint: change.mint };
}

// The model reads the size of each amount here. It writes the index, never the number.
function toAmountText({ amount }: Amount, index: number): string {
    return `@m${index} = ${amount}`;
}

// The memo program repeats the sender's memo text in a log line, and an answer that states a compute unit
// count is rejected, so the model reads neither.
function toModelLogs(logs: readonly string[]): string[] {
    const invoked: string[] = [];
    return logs.filter(line => {
        const [prefix, program = '', verb, ...rest] = line.split(' ');
        const isProgramLine = prefix === 'Program' && !program.endsWith(':');
        if (isProgramLine && verb === 'invoke') invoked.push(program);
        const insideMemo = MEMO_PROGRAMS.has(invoked.at(-1) ?? '');
        if (isProgramLine && (verb === 'success' || verb === 'failed:' || verb === 'failed')) invoked.pop();
        if (isProgramLine && verb === 'consumed' && rest.at(-1) === 'units') return false;
        if (line.startsWith('Program data: ')) return false;
        return !insideMemo || !line.startsWith('Program log: ');
    });
}

function mapStrings(value: unknown, map: (text: string) => string): unknown {
    if (typeof value === 'string') return map(value);
    if (Array.isArray(value)) return value.map(item => mapStrings(item, map));
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, map)]));
}
