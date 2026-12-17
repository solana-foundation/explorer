import {
    address,
    type Address,
    assertIsAddress,
    type Base58EncodedDataResponse,
    type Base64EncodedDataResponse,
    type CompiledTransactionMessage,
    decodeTransactionFromRpcResponse,
    getBase58Encoder,
    getBase64Encoder,
    getCompiledTransactionMessageDecoder,
    getInstructionsFromCompiledTransactionMessage,
    type ResolvedInstruction,
} from '@solana/kit';

import { type AccountResolutionResult, resolveAccounts } from './accounts.js';
import { fromRpcTransactionConfig, readTransactionConfig } from './config.js';
import { MalformedTransactionError, MissingTransactionConfigError } from './errors.js';
import { computeTransactionId } from './transaction-id.js';
import { parseTypedSignatures } from './typed-signature.js';
import type {
    AddressTableLookup,
    CompiledMessage,
    FromMessageOptions,
    ParsedTransaction,
    RawInstruction,
    RpcJsonParsedTransaction,
    RpcJsonTransaction,
    RpcParsedInstruction,
    RpcTransactionResponse,
    RpcWireTransaction,
    TransactionAccount,
    TransactionConfig,
    TransactionInstruction,
    TransactionVersion,
    TypedSignature,
} from './types.js';
import { normalizeVersion } from './version.js';
import { assertCanonicalMessage, decodeWireTransaction, tryRunDecode } from './wire.js';

const BASE58_ENCODER = getBase58Encoder();
const BASE64_ENCODER = getBase64Encoder();

type KitJsonResponse = Parameters<typeof decodeTransactionFromRpcResponse>[0];

type CompiledMessageOptions = {
    addressTableLookups: readonly AddressTableLookup[] | undefined;
    loadedAddresses: FromMessageOptions['loadedAddresses'];
    signatures: readonly (TypedSignature | undefined)[];
    /** Passed apart from the message, because kit decodes a v2 message as v1. */
    version: TransactionVersion;
};

export function fromCompiledMessage(
    message: CompiledMessage,
    options: FromMessageOptions = {},
): ParsedTransaction<RawInstruction> {
    return parseCompiledMessage(message, {
        addressTableLookups: readCompiledAddressTableLookups(message),
        loadedAddresses: options.loadedAddresses,
        signatures: parseTypedSignatures(options.signatures ?? [], message.version),
        version: message.version,
    });
}

function parseCompiledMessage(
    message: CompiledMessage,
    options: CompiledMessageOptions,
): ParsedTransaction<RawInstruction> {
    // `lookups` is `undefined` when the source did not report the tables, and always for legacy and v1.
    // A compiled message itself cannot tell an absent list from an empty one.
    const { addressTableLookups } = options;
    validateHeaderIntegrity(
        {
            numReadonlySignedAccounts: message.header.numReadonlySignerAccounts,
            numReadonlyUnsignedAccounts: message.header.numReadonlyNonSignerAccounts,
            numRequiredSignatures: message.header.numSignerAccounts,
        },
        message.staticAccounts.length,
    );

    const loadedAddresses = groupLoadedAddresses(options.loadedAddresses);
    const resolved = resolveAccounts({
        addressTableLookups: options.addressTableLookups,
        header: message.header,
        loadedAddresses,
        staticKeys: message.staticAccounts,
        version: options.version,
    });

    // kit rejects out-of-range indexes. Only v0 loads addresses, so kit sees the same account list as `resolved`.
    const kitInstructions = getInstructionsFromCompiledTransactionMessage(
        message,
        message.version === 0 ? loadedAddresses : undefined,
    );
    // kit account metas lack source and lookup table details. Reading by index keeps a repeated key's flags apart.
    const accountIndices = getInstructionAccountIndices(message);
    const instructions = kitInstructions.map((ix, i) => {
        const indices = accountIndices[i];
        // Both lists come from the same message instructions, so this branch cannot run.
        /* v8 ignore next -- @preserve */
        if (!indices) throw new Error('Instruction has no account indexes');
        return toRawInstruction(ix, indices, resolved.accounts);
    });

    return buildTransaction({
        config: readTransactionConfig(message) ?? {},
        instructions,
        lookups: addressTableLookups,
        lifetimeSpecifier: message.lifetimeToken,
        resolved,
        signatures: options.signatures,
        version: options.version,
    });
}

export function fromMessageBytes(
    bytes: Uint8Array,
    options: FromMessageOptions = {},
): ParsedTransaction<RawInstruction> {
    return fromCompiledMessage(decodeMessageBytes(bytes), options);
}

/** Wire and `json` responses hold only {@link RawInstruction}s. `jsonParsed` may add RPC-parsed ones. */
export function fromRpcTransaction(
    response: RpcTransactionResponse & { transaction: RpcWireTransaction | RpcJsonTransaction },
): ParsedTransaction<RawInstruction>;
export function fromRpcTransaction(response: RpcTransactionResponse): ParsedTransaction;
export function fromRpcTransaction(response: RpcTransactionResponse): ParsedTransaction {
    const { transaction } = response;
    if ('message' in transaction) return fromJsonResponse(transaction, response);
    return fromWireTransaction(transaction, response);
}

/**
 * Decodes message bytes into a compiled message, without the round-trip check of `fromMessageBytes`.
 * Ignores bytes past the end of the message and may decode a truncated message.
 * For input that can carry extra bytes. Re-encode the result before sending or measuring it.
 * Throws {@link UnsupportedTransactionVersionError}, {@link InvalidTransactionConfigError}
 * or {@link MalformedTransactionError}.
 */
export function decodeCompiledMessage(bytes: Uint8Array): CompiledMessage {
    return tryRunDecode(() => getCompiledTransactionMessageDecoder().decode(bytes));
}

function decodeMessageBytes(bytes: Uint8Array): CompiledMessage {
    const compiled = decodeCompiledMessage(bytes);
    assertCanonicalMessage(compiled, bytes);
    return compiled;
}

function readWireBytes([data, encoding]: Base58EncodedDataResponse | Base64EncodedDataResponse): Uint8Array {
    const encoder = encoding === 'base58' ? BASE58_ENCODER : BASE64_ENCODER;
    return tryRunDecode(() => new Uint8Array(encoder.encode(data)));
}

/**
 * Empty for legacy and v1.
 * Also empty for v0 when the response does not report the lookup tables.
 */
export function getAddressTableLookups(transaction: ParsedTransaction): readonly AddressTableLookup[] {
    return transaction.version === 0 ? (transaction.addressTableLookups ?? []) : [];
}

/**
 * Reads the lookup tables of a compiled message, to load their addresses before the message is parsed.
 * Empty for legacy and v1.
 */
export function readAddressTableLookups(message: CompiledTransactionMessage): readonly AddressTableLookup[] {
    return message.version === 0 ? toCompiledAddressTableLookups(message.addressTableLookups) : [];
}

/**
 * True when the loaded addresses and the lookup table slots disagree, so the account list may not match the message.
 * Always false for legacy and v1, which cannot load addresses.
 */
export function hasUnmatchedLookupTables(transaction: ParsedTransaction): boolean {
    return (
        transaction.version === 0 &&
        (transaction.unmatchedLookupTableAddresses !== undefined ||
            transaction.unmatchedLookupTableIndexes !== undefined)
    );
}

export function isRpcParsedInstruction(instruction: TransactionInstruction): instruction is RpcParsedInstruction {
    return 'parsed' in instruction;
}

function isWireTransaction(
    transaction: RpcWireTransaction,
): transaction is Base58EncodedDataResponse | Base64EncodedDataResponse {
    return transaction[1] === 'base58' || transaction[1] === 'base64';
}

function isRpcJsonTransaction(
    transaction: RpcJsonTransaction | RpcJsonParsedTransaction,
): transaction is RpcJsonTransaction {
    return 'header' in transaction.message;
}

function groupLoadedAddresses(
    loadedAddresses: FromMessageOptions['loadedAddresses'],
): { readonly: Address[]; writable: Address[] } | undefined {
    if (!loadedAddresses) return undefined;

    return {
        readonly: loadedAddresses.readonly.map(key => address(key)),
        writable: loadedAddresses.writable.map(key => address(key)),
    };
}

/**
 * Normalize field names:
 * - kit uses lookupTableAddress.
 * - RPC and this package use accountKey.
 */
function toCompiledAddressTableLookups(
    lookups:
        | readonly {
              lookupTableAddress: Address;
              readonlyIndexes: readonly number[];
              writableIndexes: readonly number[];
          }[]
        | undefined,
): AddressTableLookup[] {
    return (lookups ?? []).map(({ lookupTableAddress, readonlyIndexes, writableIndexes }) => ({
        accountKey: lookupTableAddress,
        readonlyIndexes,
        writableIndexes,
    }));
}

function readCompiledAddressTableLookups(message: CompiledMessage): AddressTableLookup[] | undefined {
    return message.version === 0 ? toCompiledAddressTableLookups(message.addressTableLookups) : undefined;
}

function toRpcAddressTableLookups(
    lookups: RpcJsonTransaction['message']['addressTableLookups'],
): AddressTableLookup[] | undefined {
    return lookups?.map(lookup => ({ ...lookup, accountKey: address(lookup.accountKey) }));
}

/** The account indexes of each instruction, in the order kit returns the instructions. */
function getInstructionAccountIndices(message: CompiledTransactionMessage): readonly (readonly number[])[] {
    return message.version === 1
        ? message.instructionPayloads.map(payload => payload.instructionAccountIndices)
        : message.instructions.map(ix => ix.accountIndices ?? []);
}

function toRawInstruction(
    ix: ResolvedInstruction,
    accountIndices: readonly number[],
    accounts: readonly TransactionAccount[],
): RawInstruction {
    return {
        accounts: accountIndices.map(index => {
            const account = accounts[index];
            // kit has already rejected an out-of-range index, so this branch cannot run.
            /* v8 ignore next -- @preserve */
            if (!account) throw new Error('Instruction account index is out of range');
            return account;
        }),
        // Return consistent empty data, since kit omits it and json encodings keep it.
        data: new Uint8Array(ix.data ?? []),
        programAddress: ix.programAddress,
    };
}

/** jsonParsed names programs and accounts by address, so an address outside `accountKeys` is malformed input. */
function ensureAccountExists(byAddress: ReadonlyMap<Address, TransactionAccount>, key: Address): TransactionAccount {
    const account = byAddress.get(key);
    if (!account) throw new Error(`Account address not in the resolved account list: ${key}`);
    return account;
}

/** Uses RPC header field names, so error messages stay stable for MCP payloads. */
function validateHeaderIntegrity(header: RpcJsonTransaction['message']['header'], staticKeyCount: number): void {
    const { numReadonlySignedAccounts, numReadonlyUnsignedAccounts, numRequiredSignatures } = header;

    if (numRequiredSignatures <= 0 || numRequiredSignatures > staticKeyCount) {
        throw new Error(
            `numRequiredSignatures (${numRequiredSignatures}) out of range for ${staticKeyCount} account keys.`,
        );
    }

    if (numReadonlySignedAccounts < 0 || numReadonlyUnsignedAccounts < 0) {
        throw new Error(
            `negative readonly account count (signed=${numReadonlySignedAccounts}, ` +
                `unsigned=${numReadonlyUnsignedAccounts}).`,
        );
    }

    if (
        numReadonlySignedAccounts >= numRequiredSignatures ||
        numReadonlyUnsignedAccounts > staticKeyCount - numRequiredSignatures
    ) {
        throw new Error(
            `readonly counts (signed=${numReadonlySignedAccounts}, unsigned=${numReadonlyUnsignedAccounts}) ` +
                `exceed available accounts (signers=${numRequiredSignatures}, total=${staticKeyCount}).`,
        );
    }
}

function fromJsonResponse(
    transaction: RpcJsonTransaction | RpcJsonParsedTransaction,
    response: RpcTransactionResponse,
): ParsedTransaction {
    const version = normalizeVersion(response.version);
    if ((version === 1 || version === 2) && !transaction.message.transactionConfig) {
        throw new MissingTransactionConfigError(
            `Missing transactionConfig: the RPC response omits the v${version} message config.`,
        );
    }
    return isRpcJsonTransaction(transaction)
        ? fromJsonTransaction(transaction, version, response.meta?.loadedAddresses)
        : fromJsonParsedTransaction(transaction, version);
}

function fromWireTransaction(
    transaction: RpcWireTransaction,
    response: RpcTransactionResponse,
): ParsedTransaction<RawInstruction> {
    // Wire bytes carry their own version, so a response that reports none defers to them.
    const reportedVersion =
        response.version === undefined || response.version === null ? undefined : normalizeVersion(response.version);
    if (!isWireTransaction(transaction)) {
        throw new MalformedTransactionError('Transaction encoding is neither base58 nor base64.');
    }
    const wire = decodeWireTransaction(readWireBytes(transaction));
    assertReportedVersionMatches(reportedVersion, wire.version);

    const parsed = parseCompiledMessage(wire.compiledMessage, {
        addressTableLookups: readCompiledAddressTableLookups(wire.compiledMessage),
        loadedAddresses: response.meta?.loadedAddresses,
        signatures: wire.signatures,
        version: wire.version,
    });
    return withTransactionId(parsed, wire.messageBytes);
}

function assertReportedVersionMatches(
    reportedVersion: TransactionVersion | undefined,
    wireVersion: TransactionVersion,
): void {
    if (reportedVersion !== undefined && reportedVersion !== wireVersion) {
        throw new Error(
            `Transaction version mismatch: the response reports ${reportedVersion}, the bytes encode ${wireVersion}.`,
        );
    }
}

/** Only wire bytes hold the exact signed message, so only the wire path can hash it into the ID. */
function withTransactionId(
    transaction: ParsedTransaction<RawInstruction>,
    messageBytes: Uint8Array,
): ParsedTransaction<RawInstruction> {
    if (transaction.version !== 2) return transaction;
    return { ...transaction, transactionId: computeTransactionId(messageBytes) };
}

/**
 * Decodes through kit's `json` path, which maps the fields without checks.
 * The guards keep the behaviour that path does not have.
 */
function fromJsonTransaction(
    transaction: RpcJsonTransaction,
    version: TransactionVersion,
    loadedAddresses: FromMessageOptions['loadedAddresses'],
): ParsedTransaction<RawInstruction> {
    const { message } = transaction;

    message.accountKeys.forEach(key => assertIsAddress(key));
    // Read from the raw JSON, since kit's compiled message drops an empty list and so loses "not reported".
    const addressTableLookups = version === 0 ? toRpcAddressTableLookups(message.addressTableLookups) : undefined;

    // kit's JSON decoder reads versions up to 1, and a v2 message has the v1 layout.
    const kitVersion = version === 2 ? 1 : version;
    // The JSON is the same at runtime. Only kit's branded types differ, and the checks above cover what kit skips.
    // eslint-disable-next-line typescript/consistent-type-assertions -- plain RPC strings to kit's branded types
    const kitResponse = { transaction, version: kitVersion } as unknown as KitJsonResponse;
    const { compiledMessage } = tryRunDecode(() => decodeTransactionFromRpcResponse(kitResponse));

    return parseCompiledMessage(compiledMessage, {
        // kit returns empty lists for an absent `meta`, which reads as "the tables loaded nothing".
        // The RPC value keeps "the tables were not resolved".
        loadedAddresses,
        addressTableLookups,
        signatures: parseTypedSignatures(transaction.signatures, version),
        version,
    });
}

/**
 * jsonParsed already resolves account roles, so header and index validation is not required.
 * It names the lookup tables, but not which table each loaded account came from.
 */
function fromJsonParsedTransaction(
    transaction: RpcJsonParsedTransaction,
    version: TransactionVersion,
): ParsedTransaction {
    const { message } = transaction;
    const lookups = version === 0 ? toRpcAddressTableLookups(message.addressTableLookups) : [];

    const accounts: TransactionAccount[] = message.accountKeys.map(key => ({
        address: address(key.pubkey),
        signer: key.signer,
        source: key.source === 'transaction' ? 'static' : 'lookupTable',
        writable: key.writable,
    }));
    const byAddress = new Map(accounts.map(account => [account.address, account] as const));

    const instructions: TransactionInstruction[] = message.instructions.map(ix => {
        const programAddress = ensureAccountExists(byAddress, address(ix.programId)).address;
        if ('parsed' in ix) return { parsed: ix.parsed, programAddress };

        return {
            accounts: ix.accounts.map(pubkey => ensureAccountExists(byAddress, address(pubkey))),
            data: new Uint8Array(BASE58_ENCODER.encode(ix.data)),
            programAddress,
        };
    });

    return buildTransaction({
        config: fromRpcTransactionConfig(message.transactionConfig),
        instructions,
        lookups,
        lifetimeSpecifier: message.recentBlockhash,
        resolved: { accounts },
        signatures: parseTypedSignatures(transaction.signatures, version),
        version,
    });
}

function buildTransaction<TInstruction extends TransactionInstruction>(txData: {
    config: TransactionConfig;
    instructions: TInstruction[];
    /** `undefined` means the response did not report the tables. */
    lookups: readonly AddressTableLookup[] | undefined;
    lifetimeSpecifier: string;
    resolved: AccountResolutionResult;
    signatures: readonly (TypedSignature | undefined)[];
    version: TransactionVersion;
}): ParsedTransaction<TInstruction> {
    const base = {
        accounts: txData.resolved.accounts,
        instructions: txData.instructions,
        numSignerAccounts: txData.resolved.accounts.filter(account => account.signer).length,
        lifetimeSpecifier: txData.lifetimeSpecifier,
        signatures: txData.signatures,
    };

    if (txData.version === 0) {
        return {
            ...base,
            ...(txData.lookups !== undefined && { addressTableLookups: txData.lookups }),
            ...(txData.resolved.unmatchedLookupTableAddresses && {
                unmatchedLookupTableAddresses: txData.resolved.unmatchedLookupTableAddresses,
            }),
            ...(txData.resolved.unmatchedLookupTableIndexes && {
                unmatchedLookupTableIndexes: txData.resolved.unmatchedLookupTableIndexes,
            }),
            version: 0,
        };
    }
    if (txData.version === 1) return { ...base, config: txData.config, version: 1 };
    if (txData.version === 2) return { ...base, config: txData.config, version: 2 };
    return { ...base, version: 'legacy' };
}
