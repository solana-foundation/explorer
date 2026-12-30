import type { TransactionError as KitTransactionError } from '@solana/kit';
import type { TransactionError as Web3TransactionError } from '@solana/web3.js';

const instructionErrorMessage: Map<string, string> = new Map([
    ['GenericError', 'generic instruction error'],
    ['InvalidArgument', 'invalid program argument'],
    ['InvalidInstructionData', 'invalid instruction data'],
    ['InvalidAccountData', 'invalid account data for instruction'],
    ['AccountDataTooSmall', 'account data too small for instruction'],
    ['InsufficientFunds', 'insufficient funds for instruction'],
    ['IncorrectProgramId', 'incorrect program id for instruction'],
    ['MissingRequiredSignature', 'missing required signature for instruction'],
    ['AccountAlreadyInitialized', 'instruction requires an uninitialized account'],
    ['UninitializedAccount', 'instruction requires an initialized account'],
    ['UnbalancedInstruction', 'sum of account balances before and after instruction do not match'],
    ['ModifiedProgramId', 'instruction modified the program id of an account'],
    ['ExternalAccountLamportSpend', 'instruction spent from the balance of an account it does not own'],
    ['ExternalAccountDataModified', 'instruction modified data of an account it does not own'],
    ['ReadonlyLamportChange', 'instruction changed the balance of a read-only account'],
    ['ReadonlyDataModified', 'instruction modified data of a read-only account'],
    ['DuplicateAccountIndex', 'instruction contains duplicate accounts'],
    ['ExecutableModified', 'instruction changed executable bit of an account'],
    ['RentEpochModified', 'instruction modified rent epoch of an account'],
    ['NotEnoughAccountKeys', 'insufficient account keys for instruction'],
    ['AccountDataSizeChanged', 'non-system instruction changed account size'],
    ['AccountNotExecutable', 'instruction expected an executable account'],
    ['AccountBorrowFailed', 'instruction tries to borrow reference for an account which is already borrowed'],
    ['AccountBorrowOutstanding', 'instruction left account with an outstanding borrowed reference'],
    ['DuplicateAccountOutOfSync', 'instruction modifications of multiply-passed account differ'],
    ['Custom', 'custom program error: {0}'],
    ['InvalidError', 'program returned invalid error code'],
    ['ExecutableDataModified', 'instruction changed executable accounts data'],
    ['ExecutableLamportChange', 'instruction changed the balance of a executable account'],
    ['ExecutableAccountNotRentExempt', 'executable accounts must be rent exempt'],
    ['UnsupportedProgramId', 'Unsupported program id'],
    ['CallDepth', 'Cross-program invocation call depth too deep'],
    ['MissingAccount', 'An account required by the instruction is missing'],
    ['ReentrancyNotAllowed', 'Cross-program invocation reentrancy not allowed for this instruction'],
    ['MaxSeedLengthExceeded', 'Length of the seed is too long for address generation'],
    ['InvalidSeeds', 'Provided seeds do not result in a valid address'],
    ['InvalidRealloc', 'Failed to reallocate account data'],
    ['ComputationalBudgetExceeded', 'Computational budget exceeded'],
    ['PrivilegeEscalation', 'Cross-program invocation with unauthorized signer or writable account'],
    ['ProgramEnvironmentSetupFailure', 'Failed to create program execution environment'],
    ['ProgramFailedToComplete', 'Program failed to complete'],
    ['ProgramFailedToCompile', 'Program failed to compile'],
    ['Immutable', 'Account is immutable'],
    ['IncorrectAuthority', 'Incorrect authority provided'],
    ['BorshIoError', 'Failed to serialize or deserialize account data: {0}'],
    ['AccountNotRentExempt', 'An account does not have enough lamports to be rent-exempt'],
    ['InvalidAccountOwner', 'Invalid account owner'],
    ['ArithmeticOverflow', 'Program arithmetic overflowed'],
    ['UnsupportedSysvar', 'Unsupported sysvar'],
    ['IllegalOwner', 'Provided owner is not allowed'],
]);

export type ProgramError = {
    index: number;
    message: string;
};

export type SupportedTransactionError = KitTransactionError | Web3TransactionError;

export function getTransactionInstructionError(error?: SupportedTransactionError | null): ProgramError | undefined {
    const instructionError = parseInstructionError(error);
    if (!instructionError) return;

    const { cause, index } = instructionError;
    return { index, message: cause.kind === 'custom' ? formatErrorMessage('Custom', cause.code) : cause.message };
}

type InstructionError = {
    index: number;
    cause: { kind: 'custom'; code: number } | { kind: 'builtin'; message: string };
};

export function parseInstructionError(error?: SupportedTransactionError | null): InstructionError | undefined {
    if (!error || typeof error !== 'object' || !('InstructionError' in error)) return;

    const innerError = error.InstructionError;
    if (!Array.isArray(innerError) || innerError.length < 2) return;
    // kit's JSON parser can retain RPC integers as bigint. Instruction indexes are bounded by
    // the transaction's instruction count, so convert only where the value indexes a UI array.
    const index = Number(innerError[0]);
    const inner: unknown = innerError[1];

    if (typeof inner === 'string') return { cause: { kind: 'builtin', message: formatErrorMessage(inner) }, index };
    if (inner === null || typeof inner !== 'object') return;
    if ('Custom' in inner) return { cause: { code: Number(inner.Custom), kind: 'custom' }, index };

    const [entry] = Object.entries(inner);
    if (entry === undefined) return;
    const [name, value] = entry;
    return { cause: { kind: 'builtin', message: formatErrorMessage(name, value) }, index };
}

function formatErrorMessage(name: string, value?: unknown): string {
    const message = instructionErrorMessage.get(name);
    if (message === undefined) return name;
    if (!message.includes('{0}')) return message;
    return value === undefined ? name : message.replace('{0}', String(value));
}
