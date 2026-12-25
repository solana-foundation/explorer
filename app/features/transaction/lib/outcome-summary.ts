import type { ProgramIdlNames } from '@entities/idl';
import { findFailedAnchorError, findFailedProgramAddress, parseProgramLogs } from '@entities/program-logs';
import type { NamedInstruction, TransactionWithMeta } from '@entities/transaction-data';
import { isComputeBudgetProgramId } from '@explorer/parsers/programs/compute-budget';
import { getLamportChangeExcludingFee, splitAmountsByOwner } from '@explorer/utils';
import { toKitAddress } from '@shared/lib/web3js-compat';
import type { PublicKey } from '@solana/web3.js';
import { parseInstructionError, type SupportedTransactionError } from '@utils/program-err';

import { toSafeUint } from '@/app/shared/lib/bigint-to-number';

import { generateTokenBalanceRows, type TokenBalanceRow } from './token-balance-rows';

export type OutcomeSummary =
    | { kind: 'failed'; cause: FailureCause }
    | ({ kind: 'balance-change'; instructions: NamedInstruction[] } & SubjectBalanceChange)
    | { kind: 'calls'; instructions: NamedInstruction[] }
    | { kind: 'unknown' };

type SubjectBalanceChange = { subject: PublicKey } & (
    { paid: NonEmpty<OutcomeChange>; received: OutcomeChange[] } | { paid: []; received: NonEmpty<OutcomeChange> }
);

type NonEmpty<T> = [T, ...T[]];

export type FailureCause =
    | { kind: 'transaction-error'; name: string; account: ErrorAccount | undefined }
    | ({ kind: 'builtin-instruction-error'; message: string } & FailedInstruction)
    | ({ kind: 'program-error-named'; name: string; message: string | undefined } & FailedInstruction)
    | ({ kind: 'program-error-code'; code: number } & FailedInstruction);

type FailedInstruction = { index: number; instruction: NamedInstruction | undefined };

type ErrorAccount = { kind: 'address'; address: PublicKey } | { kind: 'index'; index: number };

export type OutcomeChange =
    { kind: 'sol'; delta: bigint } | { kind: 'token'; mint: string; decimals: number; balances: TokenAmounts[] };

type TokenAmounts = Pick<TokenBalanceRow, 'postAmount' | 'preAmount'>;

export function getOutcomeSummary({
    err,
    transactionWithMeta,
    instructions,
    idlNames,
}: {
    err: SupportedTransactionError | null | undefined;
    transactionWithMeta: TransactionWithMeta | undefined;
    instructions: readonly NamedInstruction[];
    idlNames: ReadonlyMap<string, ProgramIdlNames>;
}): OutcomeSummary {
    if (err) return { cause: getFailureCause({ err, idlNames, instructions, transactionWithMeta }), kind: 'failed' };
    if (!transactionWithMeta) return { kind: 'unknown' };

    const listed = omitComputeBudget(instructions);
    const balanceChange = getSubjectBalanceChange(transactionWithMeta);
    if (balanceChange) return { ...balanceChange, instructions: listed, kind: 'balance-change' };
    if (listed.length === 0) return { kind: 'unknown' };
    return { instructions: listed, kind: 'calls' };
}

type OutcomeClass =
    FailureCause['kind'] | 'paid-and-received' | 'paid' | 'received' | 'calls-named' | 'calls-unnamed' | 'unknown';

export function toOutcomeClass(outcome: OutcomeSummary): OutcomeClass {
    switch (outcome.kind) {
        case 'failed':
            return outcome.cause.kind;
        case 'balance-change':
            if (outcome.paid.length === 0) return 'received';
            return outcome.received.length === 0 ? 'paid' : 'paid-and-received';
        case 'calls':
            return outcome.instructions.some(isNamed) ? 'calls-named' : 'calls-unnamed';
        case 'unknown':
            return 'unknown';
    }
}

export function getFailedProgramAddress(transactionWithMeta: TransactionWithMeta | undefined): string | undefined {
    return findFailedProgramAddress(parseProgramLogs(transactionWithMeta?.meta?.logMessages ?? []));
}

function isNamed({ name, programName }: NamedInstruction): boolean {
    return name !== undefined || programName !== undefined;
}

function omitComputeBudget(instructions: readonly NamedInstruction[]): NamedInstruction[] {
    const others = instructions.filter(({ programId }) => !isComputeBudgetProgramId(toKitAddress(programId)));
    return others.length > 0 ? others : [...instructions];
}

function getFailureCause({
    err,
    transactionWithMeta,
    instructions,
    idlNames,
}: {
    err: SupportedTransactionError;
    transactionWithMeta: TransactionWithMeta | undefined;
    instructions: readonly NamedInstruction[];
    idlNames: ReadonlyMap<string, ProgramIdlNames>;
}): FailureCause {
    const instructionError = parseInstructionError(err);
    if (!instructionError) return getTransactionErrorCause(err, transactionWithMeta);

    const { cause, index } = instructionError;
    const failed: FailedInstruction = { index, instruction: instructions.at(index) };
    if (cause.kind === 'builtin') return { ...failed, kind: 'builtin-instruction-error', message: cause.message };

    const anchorError = findFailedAnchorError(
        parseProgramLogs(transactionWithMeta?.meta?.logMessages ?? []),
        cause.code,
    );
    if (anchorError) {
        return { ...failed, kind: 'program-error-named', message: anchorError.message, name: anchorError.name };
    }

    const failedProgramAddress = getFailedProgramAddress(transactionWithMeta);
    const name =
        failedProgramAddress === undefined
            ? undefined
            : idlNames.get(failedProgramAddress)?.resolveErrorName?.(cause.code);
    if (name !== undefined) return { ...failed, kind: 'program-error-named', message: undefined, name };

    return { ...failed, code: cause.code, kind: 'program-error-code' };
}

function getTransactionErrorCause(
    err: SupportedTransactionError,
    transactionWithMeta: TransactionWithMeta | undefined,
): FailureCause {
    if (typeof err === 'string') return { account: undefined, kind: 'transaction-error', name: err };

    const [entry, ...otherEntries] = Object.entries(err);
    if (!entry || otherEntries.length > 0) {
        return { account: undefined, kind: 'transaction-error', name: JSON.stringify(err) };
    }

    const [name, detail] = entry;
    const hasPrimitiveDetail = ['bigint', 'number', 'string'].includes(typeof detail);
    return {
        account: getErrorAccount(detail, transactionWithMeta),
        kind: 'transaction-error',
        name: hasPrimitiveDetail ? `${name}: ${detail}` : name,
    };
}

function getErrorAccount(
    detail: unknown,
    transactionWithMeta: TransactionWithMeta | undefined,
): ErrorAccount | undefined {
    if (detail === null || typeof detail !== 'object' || !('account_index' in detail)) return undefined;
    const index = toSafeUint(detail.account_index);
    if (index === undefined) return undefined;

    const address = transactionWithMeta?.transaction.message.accountKeys.at(index)?.pubkey;
    return address ? { address, kind: 'address' } : { index, kind: 'index' };
}

function getSubjectBalanceChange({ meta, transaction }: TransactionWithMeta): SubjectBalanceChange | undefined {
    // Without a token balance list, a swap reads as a SOL payment.
    if (!meta?.preTokenBalances || !meta.postTokenBalances) return undefined;

    const { accountKeys } = transaction.message;
    const tokenDeltas = getTokenDeltas(meta.preTokenBalances, meta.postTokenBalances, accountKeys);

    for (const [index, { pubkey, signer }] of accountKeys.entries()) {
        if (!signer) continue;

        const changes = [
            ...getSolChange(meta, index),
            ...sumByMint(tokenDeltas.filter(({ owner }) => owner === pubkey.toBase58())),
        ];
        const paid = changes.filter(change => getRawDelta(change) < 0n);
        const received = changes.filter(change => getRawDelta(change) > 0n);
        if (isNonEmpty(paid)) return { paid, received, subject: pubkey };
        if (isNonEmpty(received)) return { paid: [], received, subject: pubkey };
    }
    return undefined;
}

function isNonEmpty<T>(items: T[]): items is NonEmpty<T> {
    return items.length > 0;
}

type Meta = NonNullable<TransactionWithMeta['meta']>;
type TokenBalances = NonNullable<Meta['preTokenBalances']>;

function getSolChange(meta: Meta, index: number): OutcomeChange[] {
    const delta = getLamportChangeExcludingFee(meta, index);
    return delta === undefined || delta === 0n ? [] : [{ delta, kind: 'sol' }];
}

type TokenDelta = TokenAmounts & { owner: string | undefined; mint: string; decimals: number };

function getTokenDeltas(
    preTokenBalances: TokenBalances,
    postTokenBalances: TokenBalances,
    accountKeys: TransactionWithMeta['transaction']['message']['accountKeys'],
): TokenDelta[] {
    return generateTokenBalanceRows(preTokenBalances, postTokenBalances, accountKeys).flatMap(
        ({ decimals, mint, owner: postOwner, postAmount, preAmount, preOwner }) =>
            splitAmountsByOwner({ postAmount, postOwner, preAmount, preOwner }).map(amounts => ({
                ...amounts,
                decimals,
                mint,
            })),
    );
}

function sumByMint(tokenDeltas: readonly TokenDelta[]): OutcomeChange[] {
    const changes = new Map<string, Extract<OutcomeChange, { kind: 'token' }>>();
    for (const { decimals, mint, postAmount, preAmount } of tokenDeltas) {
        const balances = changes.get(mint)?.balances ?? [];
        changes.set(mint, { balances: [...balances, { postAmount, preAmount }], decimals, kind: 'token', mint });
    }
    return [...changes.values()].filter(change => getRawDelta(change) !== 0n);
}

function getRawDelta(change: OutcomeChange): bigint {
    if (change.kind === 'sol') return change.delta;
    return change.balances.reduce((sum, { postAmount, preAmount }) => sum + postAmount - preAmount, 0n);
}
