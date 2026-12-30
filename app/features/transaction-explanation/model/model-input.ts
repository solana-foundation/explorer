import { findFailedProgramAddress, parseProgramLogs } from '@entities/program-logs/server';
import { applyNameSources, type ResolvedNames, resolveNamesFromData } from '@entities/transaction-data';
import {
    type Argument,
    type LogEvent,
    parseArgument,
    parseLogEvents,
    parseName,
} from '@entities/untrusted-text/server';
import type { BalanceChange, InspectedTransaction, TransactionInstructionEntry } from '@explorer/entity-inspector';
import { BPF_UPGRADEABLE_LOADER_PROGRAM_LABEL } from '@explorer/parsers';
import { formatDecimal } from '@explorer/utils';
import { toLegacyPublicKey } from '@shared/lib/web3js-compat';
import { address, getBase58Encoder, getU32Decoder, type ReadonlyUint8Array } from '@solana/kit';
import { SUPPORTED_MEMO_PROGRAM_ADDRESSES } from '@solana-program/memo';
import {
    getTransferSolInstructionDataDecoder,
    getTransferSolWithSeedInstructionDataDecoder,
    SYSTEM_PROGRAM_ADDRESS,
    SystemInstruction,
} from '@solana-program/system';
import type { Cluster } from '@utils/cluster';
import { SOL_DECIMALS } from '@utils/index';
import { parseInstructionError } from '@utils/program-err';

import { SOL_SYMBOL } from '@/app/shared/lib/sol-symbol';

import type { Amount } from './explanation';
import type { Label, ParseContext } from './parse-explanation';

type InstructionEntry = Omit<TransactionInstructionEntry, 'inner_instructions'>;

const MEMO_PROGRAMS = new Set<string>(SUPPORTED_MEMO_PROGRAM_ADDRESSES);
const OMITTED_TEXT = '<text omitted>';
// One instruction of the IDL fixtures has at most 35 names, and author text must not fill the model input.
const MAX_AUTHOR_NAMES = 100;

export function getMints({ balanceChanges }: InspectedTransaction): string[] {
    return [...new Set(balanceChanges.flatMap(change => (change.asset === 'token' ? [change.mint] : [])))];
}

export function findCustomError({
    payload: { entity },
}: InspectedTransaction): { code: number; programAddress: string } | undefined {
    const cause = parseInstructionError(entity.error)?.cause;
    const programAddress = findFailedProgramAddress(parseProgramLogs(entity.log_messages ?? []));
    return cause?.kind === 'custom' && programAddress ? { code: cause.code, programAddress } : undefined;
}

export function buildModelInput(
    { balanceChanges, idlNames, payload: { entity } }: InspectedTransaction,
    {
        cluster,
        errorName: rawErrorName,
        getLabel,
        maxBytes,
    }: {
        cluster: Cluster;
        errorName: string | undefined;
        getLabel: (address: string, programName: string | undefined) => Label | undefined;
        maxBytes: number;
    },
): { input: string | undefined; context: ParseContext } {
    const accounts = entity.accounts.map(account => account.address);
    const amounts: Amount[] = [];
    const instructionError = parseInstructionError(entity.error);
    const errorName = rawErrorName === undefined ? undefined : parseName(rawErrorName);

    const toAccountReference = (address: string): string => {
        const known = accounts.indexOf(address);
        return `@a${known === -1 ? accounts.push(address) - 1 : known}`;
    };
    const authorNames = new Set<string>();
    // The Explorer wrote the names of a bundled decoder. The author of a program chose any other name.
    const isWithinNameLimit = (name: string, source: InstructionEntry['source']): boolean => {
        if (source === 'bundled') return true;
        if (authorNames.size < MAX_AUTHOR_NAMES) authorNames.add(name);
        return authorNames.has(name);
    };
    const toModelArgument = (argument: Argument, source: InstructionEntry['source']): unknown => {
        switch (argument.kind) {
            case 'address':
                return toAccountReference(argument.address);
            case 'number':
            case 'boolean':
                return argument.value;
            case 'variant':
                return isWithinNameLimit(argument.name, source) ? argument.name : OMITTED_TEXT;
            case 'list':
                return argument.items.map(item => toModelArgument(item, source));
            case 'record':
                return Object.fromEntries(
                    argument.fields
                        .filter(([name]) => isWithinNameLimit(name, source))
                        .map(([name, value]) => [name, toModelArgument(value, source)]),
                );
            case 'empty':
                return undefined;
            case 'text':
                return OMITTED_TEXT;
        }
    };
    const toAmountReference = (amount: Amount): string => `@m${amounts.push(amount) - 1}`;
    const programNames = new Map<string, string>();

    const toInstruction = (instruction: InstructionEntry): Record<string, unknown> => {
        const { source } = instruction;
        const toName = (text = ''): string | undefined => {
            const name = parseName(text);
            return name !== undefined && isWithinNameLimit(name, source) ? name : undefined;
        };
        const base = {
            accounts: instruction.accounts.map(toAccountReference),
            program: toAccountReference(instruction.program_id),
        };
        const names = instruction.decoded
            ? { name: instruction.decoded.type, programName: instruction.decoded.program }
            : resolveUndecodedNames({ cluster, idlNames }, instruction);
        const programName = toName(names.programName);
        if (programName !== undefined) programNames.set(instruction.program_id, programName);
        if (MEMO_PROGRAMS.has(instruction.program_id)) {
            return { ...base, memo_bytes: getBase58Encoder().encode(instruction.data).length };
        }
        const type = toName(names.name);
        if (!instruction.decoded) return { ...base, ...(type === undefined ? {} : { type }) };
        const { accounts: roles = getBufferRoles(instruction), info } = instruction.decoded;
        const amount = getInstructionAmount(instruction);
        return {
            ...base,
            info: toModelArgument(parseArgument(info), source),
            type: type ?? OMITTED_TEXT,
            ...(roles ? { roles: toModelArgument(parseArgument(roles), source) } : {}),
            ...(amount ? { amount: toAmountReference(amount) } : {}),
        };
    };

    const failureEvents = parseLogEvents(entity.log_messages ?? []).flatMap(event =>
        toModelEvent(event, toAccountReference),
    );
    const fields = {
        balance_changes: balanceChanges.map(change => ({
            account: toAccountReference(change.account),
            amount: toAmountReference(toAmount(change)),
            change: change.delta.startsWith('-') ? 'decrease' : 'increase',
            ...(change.asset === 'token'
                ? {
                      mint: toAccountReference(change.mint),
                      ...(change.owner ? { owner: toAccountReference(change.owner) } : {}),
                  }
                : { asset: SOL_SYMBOL }),
        })),
        error: mapStrings(entity.error, text => parseName(text) ?? OMITTED_TEXT),
        ...(errorName ? { error_name: errorName } : {}),
        ...(instructionError ? { failed_instruction: instructionError.index + 1 } : {}),
        ...(failureEvents.length > 0 ? { failure_events: failureEvents } : {}),
        instructions: entity.instructions.map((instruction, index) => ({
            number: index + 1,
            ...toInstruction(instruction),
            inner: instruction.inner_instructions.map(toInstruction),
        })),
        signers: entity.signers.map(toAccountReference),
        status: entity.status,
    };

    const labels = new Map(
        accounts.flatMap((address, index) => {
            const label = getLabel(address, programNames.get(address));
            return label ? [[`@a${index}`, label] as const] : [];
        }),
    );
    const context: ParseContext = {
        accounts,
        amounts,
        customErrorCode: instructionError?.cause.kind === 'custom' ? instructionError.cause.code : undefined,
        failed: entity.status === 'failed',
        instructionCount: entity.instructions.length,
        labels: [
            ...labels.values(),
            ...[errorName, ...failureEvents.map(({ name }) => name)].flatMap(name =>
                typeof name === 'string' ? [{ source: 'program' as const, text: name }] : [],
            ),
        ],
    };

    const input = JSON.stringify(
        {
            ...fields,
            amounts: amounts.map(toAmountText),
            labels: Object.fromEntries([...labels].map(([reference, { text }]) => [reference, text])),
        },
        (_key, field: unknown) => (typeof field === 'bigint' ? field.toString() : field),
    );
    return { context, input: new TextEncoder().encode(input).length <= maxBytes ? input : undefined };
}

// The naming of the transaction page, with the IDLs that the inspector already fetched.
function resolveUndecodedNames(
    { cluster, idlNames }: { cluster: Cluster; idlNames: InspectedTransaction['idlNames'] },
    { data, program_id: programAddress }: InstructionEntry,
): ResolvedNames {
    const names = idlNames.get(programAddress);
    const pageNames = names && {
        programName: names.programName(),
        resolveErrorName: undefined,
        resolveInstructionName: names.instructionName,
    };
    return applyNameSources({
        cluster,
        idlNames: new Map(pageNames && [[programAddress, pageNames]]),
        names: resolveNamesFromData({
            cluster,
            data: getBase58Encoder().encode(data),
            programId: toLegacyPublicKey(address(programAddress)),
        }),
    });
}

// The decoder calls the buffer `account`, as the RPC does, and the model then takes it for the program.
function getBufferRoles({ accounts, decoded, source }: InstructionEntry): Record<string, string> | undefined {
    if (source !== 'bundled' || decoded?.program !== BPF_UPGRADEABLE_LOADER_PROGRAM_LABEL) return undefined;
    if (decoded.type !== 'initializeBuffer' && decoded.type !== 'write') return undefined;
    const [buffer, authority] = accounts;
    return buffer && authority ? { authority, buffer } : undefined;
}

function getInstructionAmount({ data, decoded, program_id: programAddress }: InstructionEntry): Amount | undefined {
    if (programAddress === SYSTEM_PROGRAM_ADDRESS) return getSolTransferAmount(getBase58Encoder().encode(data));
    const mint = decoded?.accounts?.['mint'];
    return decoded?.ui_amount !== undefined && mint ? { amount: decoded.ui_amount, asset: 'token', mint } : undefined;
}

// Read from the data, because the IDL and the bundled decoder give the lamports different field names.
function getSolTransferAmount(data: ReadonlyUint8Array): Amount | undefined {
    switch (getU32Decoder().decode(data)) {
        case SystemInstruction.TransferSol:
            return toSolAmount(getTransferSolInstructionDataDecoder().decode(data).amount);
        case SystemInstruction.TransferSolWithSeed:
            return toSolAmount(getTransferSolWithSeedInstructionDataDecoder().decode(data).amount);
        default:
            return undefined;
    }
}

function toSolAmount(lamports: bigint): Amount {
    return { amount: formatDecimal(lamports, SOL_DECIMALS), asset: 'sol' };
}

function toAmount(change: BalanceChange): Amount {
    const amount = change.delta.startsWith('-') ? change.delta.slice(1) : change.delta;
    return change.asset === 'sol' ? { amount, asset: 'sol' } : { amount, asset: 'token', mint: change.mint };
}

function toAmountText({ amount }: Amount, index: number): string {
    return `@m${index} = ${amount}`;
}

// `unrecognised` is dropped even when it holds the only reason of a failure: an unknown reason is safer than sender text.
function toModelEvent(event: LogEvent, toAccountReference: (address: string) => string): Record<string, unknown>[] {
    const program = toAccountReference(event.program);
    switch (event.kind) {
        case 'failed':
            return [{ cause: event.cause, event: event.kind, program }];
        case 'anchor-error':
            return [{ code: event.code, event: event.kind, name: event.name, program }];
        case 'known-error':
            return [{ event: event.kind, message: event.message, program }];
        case 'unrecognised':
            return [];
    }
}

function mapStrings(value: unknown, map: (text: string) => string): unknown {
    if (typeof value === 'string') return map(value);
    if (Array.isArray(value)) return value.map(item => mapStrings(item, map));
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, map)]));
}
