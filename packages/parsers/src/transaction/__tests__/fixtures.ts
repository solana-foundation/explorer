import {
    AccountRole,
    address,
    type Address,
    appendTransactionMessageInstructions,
    blockhash,
    type CompiledTransactionMessage,
    type CompiledTransactionMessageWithLifetime,
    compileTransactionMessage,
    createTransactionMessage,
    getBase16Encoder,
    getBase58Decoder,
    getBase58Encoder,
    getBase64Decoder,
    getCompiledTransactionMessageEncoder,
    getTransactionEncoder,
    type Instruction,
    pipe,
    setTransactionMessageFeePayer,
    setTransactionMessageLifetimeUsingBlockhash,
    signature,
    type SignatureBytes,
    type Transaction,
    TRANSACTION_CONFIG_COMPUTE_UNIT_LIMIT_BIT_MASK,
    type V0CompiledTransactionMessage,
} from '@solana/kit';
import { getSetComputeUnitLimitInstruction } from '@solana-program/compute-budget';
import { assert } from 'vitest';

import { gen } from '../../__tests__/gen.js';
import { SIGNATURE_SCHEME } from '../constants.js';
import { fromCompiledMessage } from '../parse.js';
import type {
    CompiledMessage,
    ParsedTransaction,
    RawInstruction,
    RpcJsonParsedTransaction,
    RpcJsonTransaction,
    RpcTransactionConfig,
    RpcWireTransaction,
    TransactionVersion,
    TypedSignature,
} from '../types.js';

const BLOCKHASH = { blockhash: blockhash(gen.blockhash(7)), lastValidBlockHeight: 100n } as const;
const FEE_PAYER = gen.address(1);
const PROGRAM_ADDRESS = gen.address(2);
const SECOND_SIGNER = gen.address(3);
const LOOKUP_TABLE_ADDRESS = gen.address(9);
const LOOKUP_TABLE_LOADED_ADDRESS = gen.address(10);
export const INSTRUCTION_DATA: Uint8Array = new Uint8Array([1, 2, 3]);
const INSTRUCTION_DATA_BASE58 = 'Ldp';
const RPC_TRANSACTION_CONFIG_WITHOUT_LIMITS: RpcTransactionConfig = {
    computeUnitLimit: null,
    heapSize: null,
    loadedAccountsDataSizeLimit: null,
    priorityFee: null,
};

type MessageFixture = { compiled: CompiledMessage; messageBytes: Uint8Array };
type KitTransactionVersion = Exclude<TransactionVersion, 2>;

const ML_DSA_44_BUMP = 254;
const ML_DSA_44_PUBLIC_KEY = new Uint8Array(1312).fill(7);
const ML_DSA_44_SIGNATURE_BYTES = new Uint8Array(2420).fill(8);

export const ML_DSA_44_SIGNATURE: TypedSignature = {
    bump: ML_DSA_44_BUMP,
    mlDsaPublicKey: ML_DSA_44_PUBLIC_KEY,
    scheme: SIGNATURE_SCHEME.mlDsa44,
    signature: ML_DSA_44_SIGNATURE_BYTES,
};

export function mlDsa44Entry(scheme = 0x01): Uint8Array {
    return new Uint8Array([scheme, ML_DSA_44_BUMP, ...ML_DSA_44_PUBLIC_KEY, ...ML_DSA_44_SIGNATURE_BYTES]);
}

export function mlDsa44EntryBase58(): string {
    return getBase58Decoder().decode(mlDsa44Entry());
}

export const ED25519_SIGNATURE: TypedSignature = {
    scheme: SIGNATURE_SCHEME.ed25519,
    signature: signature(gen.signature(1)),
};

export function ed25519Entry(): Uint8Array {
    return new Uint8Array([0x00, ...getBase58Encoder().encode(gen.signature(1))]);
}

/** The v2 message of `test_txid_message_vectors`, blueshift-gg/solana-sdk at 8259fec, `message/src/versions/mod.rs`. */
const REFERENCE_V2_MESSAGE_HEX =
    '820100010400000004040404040404040404040404040404040404040404040404040404040404040103010101010101010101' +
    '010101010101010101010101010101010101010101010102020202020202020202020202020202020202020202020202020202' +
    '02020202030303030303030303030303030303030303030303030303030303030303030310270000020203000001010203';

export const REFERENCE_V2_TRANSACTION_ID = 'd5fbdabcd1c7d623af43ddc21cf404e3e3ea62459c2520de5448ae318e5dac9f';

/** Base58 of the reference ID followed by 32 bytes of 0xff, as `txid::index_key` builds it. */
export const REFERENCE_V2_INDEX_KEY =
    '5H8wPRzMihJgA75nrxRTgQrSXLYvRQF2uKCTAaF3rqSCLHyhULyskN3PQ2BRxzUdWYxvHv7TMdHBXvdBhGTjpDUz';

/**
 * Edgenet slot 3455, `2T8PcjxtR2PcANFiMuAHL85yPZFDPSRW2mLzQHbJt3Zdpgjym3WwSf2NwR9SwTybfWyFUsqoxxmMSD13BM8itANJ`.
 * Signers: Ed25519 {@link EDGENET_ED25519_SIGNER}, then ML-DSA-44 {@link EDGENET_ML_DSA_44_SIGNER}. 4,013 wire bytes.
 */
const EDGENET_MIXED_V2_MESSAGE_HEX =
    '820200010c0000007b7a1d825d361117c31fb46e21986dff8e5d491b981eb038005ae4141029dec602046355691c178a8ff91007a7478afb' +
    '955ef7352c63e7b25703984cf78b26e21a565dd5317d381b9df25bae4faeff9fb6e0bace9162d4369159eceadfc0604efd139f49439e9db0' +
    '95bc4111ed25d35795d831bc55a047f4b1d7f6aee3777bb41220000000000000000000000000000000000000000000000000000000000000' +
    '0000102700000000020003020c0003020c0000020200000040420f000000000001020200000040420f0000000000';

export const EDGENET_MIXED_V2_WIRE_BYTES = 4013;
export const EDGENET_ED25519_SIGNER: Address = address('7gkuBN82Zmwey6MZFBM4bHsNdc6sjuPbujsXa9XJqtZT');
export const EDGENET_ML_DSA_44_SIGNER: Address = address('7KHTyjoF4NQ19nv7eBrzxXo73MqDPFLPMY4fYSge3ouL');

/**
 * Edgenet slot 15010, `2ZvC7YYdfdefUM1wYRuttNKFGNy9XuHhq86PAUZiBz5RTr5N9WKBWDyyLCVmuqNgnNBZViS9bWHgv7bcd6HjUiKG`.
 * One ML-DSA-44 signer. 3,906 wire bytes.
 */
const EDGENET_ML_DSA_44_V2_MESSAGE_HEX =
    '820100010f000000161ecbae6fe95b84f9560921a0c9e45e736a083bc2bd4c332b6c263404358ee40103accb4d7f68317ad402c2aefc5259' +
    'b8e4a10cd0d5ce0f5df7a7865b41f03d8e5516e120d0dffab8afaceea11d0db8b7b3ef3a3a6802d955dd37508cc5007c81c300000000000' +
    '000000000000000000000000000000000000000000000000000000000000000000000a62700000000000402020c0000010200000038bfb9' +
    '5800000000';

export const EDGENET_ML_DSA_44_V2_WIRE_BYTES = 3906;

export function edgenetMixedV2Message(): Uint8Array {
    return new Uint8Array(getBase16Encoder().encode(EDGENET_MIXED_V2_MESSAGE_HEX));
}

export function edgenetMlDsa44V2Message(): Uint8Array {
    return new Uint8Array(getBase16Encoder().encode(EDGENET_ML_DSA_44_V2_MESSAGE_HEX));
}

export function referenceV2Message(): Uint8Array {
    return new Uint8Array(getBase16Encoder().encode(REFERENCE_V2_MESSAGE_HEX));
}

export function twoSignerV2Message(): Uint8Array {
    const bytes = encode(
        compile(1, [
            {
                accounts: [
                    { address: FEE_PAYER, role: AccountRole.WRITABLE_SIGNER },
                    { address: SECOND_SIGNER, role: AccountRole.READONLY_SIGNER },
                ],
                data: INSTRUCTION_DATA,
                programAddress: PROGRAM_ADDRESS,
            },
        ]),
    );
    bytes[0] = 0x82;
    return bytes;
}

export function v2WireBytes(
    entries: readonly Uint8Array[] = [ed25519Entry()],
    messageBytes: Uint8Array = referenceV2Message(),
): Uint8Array {
    return new Uint8Array([...messageBytes, ...entries.flatMap(entry => [...entry])]);
}

function compiledMessageFor(version: KitTransactionVersion): CompiledMessage {
    const instruction: Instruction = { data: INSTRUCTION_DATA, programAddress: PROGRAM_ADDRESS };
    if (version !== 1) return compile(version, [instruction]);

    return compile(version, [
        { ...instruction, accounts: [{ address: FEE_PAYER, role: AccountRole.WRITABLE_SIGNER }] },
    ]);
}

function compile(version: KitTransactionVersion, instructions: readonly Instruction[]): CompiledMessage {
    return compileTransactionMessage(
        pipe(
            createTransactionMessage({ version }),
            m => setTransactionMessageFeePayer(FEE_PAYER, m),
            m => setTransactionMessageLifetimeUsingBlockhash(BLOCKHASH, m),
            m => appendTransactionMessageInstructions(instructions, m),
        ),
    );
}

/** A v0 message with one address loaded from a lookup table, for a test that needs a real ALT entry. */
export function v0CompiledWithLookupTable(): MessageFixture & { loadedAddress: Address; lookupTableAddress: Address } {
    const compiled = compile(0, [
        {
            accounts: [
                {
                    address: LOOKUP_TABLE_LOADED_ADDRESS,
                    addressIndex: 0,
                    lookupTableAddress: LOOKUP_TABLE_ADDRESS,
                    role: AccountRole.WRITABLE,
                },
            ],
            data: INSTRUCTION_DATA,
            programAddress: PROGRAM_ADDRESS,
        },
    ]);

    return {
        ...withMessageBytes(compiled),
        loadedAddress: LOOKUP_TABLE_LOADED_ADDRESS,
        lookupTableAddress: LOOKUP_TABLE_ADDRESS,
    };
}

/** The fee payer at index 0 and again as a readonly key at index 2, with one instruction naming both. */
export function compiledWithDuplicateFeePayer(version: KitTransactionVersion): CompiledMessage {
    const compiled = compiledMessageFor(version);
    const [feePayer, program] = compiled.staticAccounts;
    assert.isDefined(feePayer);
    assert.isDefined(program);
    const header = { ...compiled.header, numReadonlyNonSignerAccounts: 2 };
    const staticAccounts = [feePayer, program, feePayer];

    if (compiled.version === 1) {
        const [instructionHeader] = compiled.instructionHeaders;
        const [instructionPayload] = compiled.instructionPayloads;
        assert.isDefined(instructionHeader);
        assert.isDefined(instructionPayload);
        return {
            ...compiled,
            header,
            instructionHeaders: [{ ...instructionHeader, numInstructionAccounts: 2 }],
            instructionPayloads: [{ ...instructionPayload, instructionAccountIndices: [0, 2] }],
            staticAccounts,
        };
    }

    return { ...compiled, header, instructions: [{ accountIndices: [0, 2], programAddressIndex: 1 }], staticAccounts };
}

/** A v0 message whose lookup table loads the fee payer again, with one instruction naming both copies. */
export function v0CompiledWithFeePayerInLUT(): {
    compiled: CompiledMessage;
    loadedAddresses: { readonly: Address[]; writable: Address[] };
    lookupTableAddress: Address;
} {
    const compiled: CompiledTransactionMessageWithLifetime & V0CompiledTransactionMessage = {
        addressTableLookups: [{ lookupTableAddress: LOOKUP_TABLE_ADDRESS, readonlyIndexes: [], writableIndexes: [0] }],
        header: { numReadonlyNonSignerAccounts: 1, numReadonlySignerAccounts: 0, numSignerAccounts: 1 },
        instructions: [{ accountIndices: [0, 2], programAddressIndex: 1 }],
        lifetimeToken: BLOCKHASH.blockhash,
        staticAccounts: [FEE_PAYER, PROGRAM_ADDRESS],
        version: 0,
    };

    return {
        compiled,
        loadedAddresses: { readonly: [], writable: [FEE_PAYER] },
        lookupTableAddress: LOOKUP_TABLE_ADDRESS,
    };
}

/**
 * A message with `numSigners` required signers, built by hand since kit's compiler caps a message at 64 accounts.
 * The 128-signer boundary needs v0: in legacy, a first header byte of 128 or more reads as a version prefix.
 */
export function transactionWithSigners(version: 'legacy' | 0, numSigners: number): MessageFixture {
    const signers = Array.from({ length: numSigners }, (_, i) => gen.address(100 + i));
    const base = {
        header: { numReadonlyNonSignerAccounts: 1, numReadonlySignerAccounts: 0, numSignerAccounts: numSigners },
        instructions: [{ programAddressIndex: numSigners }],
        lifetimeToken: BLOCKHASH.blockhash,
        staticAccounts: [...signers, PROGRAM_ADDRESS],
    };

    return withMessageBytes(version === 0 ? { ...base, addressTableLookups: [], version } : { ...base, version });
}

export function legacyTransactionWithHeader(header: Partial<CompiledMessage['header']>): MessageFixture {
    const base = compiledMessageFor('legacy');
    const compiled = { ...base, header: { ...base.header, ...header } };

    return {
        compiled,
        get messageBytes() {
            return encode(compiled);
        },
    };
}

function encode(compiled: CompiledTransactionMessage): Uint8Array {
    return new Uint8Array(getCompiledTransactionMessageEncoder().encode(compiled));
}

function withMessageBytes(compiled: CompiledMessage): MessageFixture {
    return { compiled, messageBytes: encode(compiled) };
}

type TransactionFixture = (() => ParsedTransaction<RawInstruction>) & {
    compiled: () => CompiledMessage;
    messageBytes: () => Uint8Array;
};

function transactionFixture(version: KitTransactionVersion): TransactionFixture {
    return Object.assign(() => fromCompiledMessage(compiledMessageFor(version)), {
        compiled: () => compiledMessageFor(version),
        messageBytes: () => encode(compiledMessageFor(version)),
    });
}

export const legacyTransaction: TransactionFixture = transactionFixture('legacy');
export const v0Transaction: TransactionFixture = transactionFixture(0);
export const v1Transaction: TransactionFixture = transactionFixture(1);

type V1Config = {
    configMask: number;
    configValues: Extract<CompiledTransactionMessage, { version: 1 }>['configValues'];
};

/** Overrides a compiled v1 message's config, so a spec can express any mask. */
export function v1CompiledWithConfig(overrides: V1Config): CompiledMessage {
    return { ...compiledMessageFor(1), ...overrides };
}

function computeUnitLimitConfig(computeUnitLimit: number): V1Config {
    return {
        configMask: TRANSACTION_CONFIG_COMPUTE_UNIT_LIMIT_BIT_MASK,
        configValues: [{ kind: 'u32', value: computeUnitLimit }],
    };
}

export function v1MessageBytesWithHalfSetPriorityFeeMask(): Uint8Array {
    return encode(v1CompiledWithConfig({ configMask: 0b01, configValues: [{ kind: 'u64', value: 1n }] }));
}

/** `undefined` produces a v1 message with no config at all, for the absent-limit fallback case. */
export function v1TransactionWithConfig(
    overrides: { computeUnitLimit: number } | undefined,
): Extract<ParsedTransaction, { version: 1 }> {
    const config = overrides ? computeUnitLimitConfig(overrides.computeUnitLimit) : { configMask: 0, configValues: [] };
    return fromCompiledMessage(v1CompiledWithConfig(config)) as Extract<ParsedTransaction, { version: 1 }>;
}

/** A transaction built from bare instructions. */
export function transactionWithInstructions(
    version: KitTransactionVersion,
    instructions: readonly Instruction[],
): ParsedTransaction {
    return fromCompiledMessage(compile(version, instructions));
}

export function v1TransactionWithLimitAndInstructions(
    computeUnitLimit: number,
    instructions: readonly Instruction[],
): ParsedTransaction {
    return fromCompiledMessage({ ...compile(1, instructions), ...computeUnitLimitConfig(computeUnitLimit) });
}

export function setComputeUnitLimit(units: number): Instruction {
    return getSetComputeUnitLimitInstruction({ units });
}

export function transferInstruction(): Instruction {
    return { data: INSTRUCTION_DATA, programAddress: gen.systemProgram };
}

/** A program outside the built-in-programs list, reserved at the 200k default. */
export function bpfInstruction(): Instruction {
    return { data: INSTRUCTION_DATA, programAddress: gen.address(30) };
}

export function jsonResponse(version: TransactionVersion = 1): {
    transaction: RpcJsonTransaction;
    version: TransactionVersion;
} {
    const compiled = compiledMessageFor(version === 2 ? 1 : version);
    const [feePayer, program] = compiled.staticAccounts;
    assert.isDefined(feePayer);
    assert.isDefined(program);
    let accounts: number[];
    if (compiled.version === 1) {
        const [instructionPayload] = compiled.instructionPayloads;
        assert.isDefined(instructionPayload);
        accounts = [...instructionPayload.instructionAccountIndices];
    } else {
        const [instruction] = compiled.instructions;
        assert.isDefined(instruction);
        accounts = [...(instruction.accountIndices ?? [])];
    }

    return {
        transaction: {
            message: {
                accountKeys: [feePayer, program],
                header: {
                    numReadonlySignedAccounts: compiled.header.numReadonlySignerAccounts,
                    numReadonlyUnsignedAccounts: compiled.header.numReadonlyNonSignerAccounts,
                    numRequiredSignatures: compiled.header.numSignerAccounts,
                },
                instructions: [{ accounts, data: INSTRUCTION_DATA_BASE58, programIdIndex: 1 }],
                recentBlockhash: compiled.lifetimeToken,
                ...(compiled.version === 1 && { transactionConfig: RPC_TRANSACTION_CONFIG_WITHOUT_LIMITS }),
            },
            signatures: [gen.signature(1)],
        },
        version,
    };
}

/** An `encoding: 'jsonParsed'` response, built from the same compiled message fixtures. */
export function jsonParsedResponse(version: TransactionVersion = 1): {
    transaction: RpcJsonParsedTransaction;
    version: TransactionVersion;
} {
    const compiled = compiledMessageFor(version === 2 ? 1 : version);
    const [feePayer, program] = compiled.staticAccounts;
    assert.isDefined(feePayer);
    assert.isDefined(program);

    return {
        transaction: {
            message: {
                accountKeys: [
                    { pubkey: feePayer, signer: true, source: 'transaction' as const, writable: true },
                    { pubkey: program, signer: false, source: 'transaction' as const, writable: false },
                ],
                instructions: [{ accounts: [], data: INSTRUCTION_DATA_BASE58, programId: program }],
                recentBlockhash: compiled.lifetimeToken,
                ...(compiled.version === 1 && { transactionConfig: RPC_TRANSACTION_CONFIG_WITHOUT_LIMITS }),
            },
            signatures: [gen.signature(1)],
        },
        version,
    };
}

/** What the RPC serves under `base64` and `base58`: the full wire transaction, message plus signatures. */
export function wireResponse(
    version: KitTransactionVersion = 1,
    encoding: 'base58' | 'base64' = 'base64',
): WireResponse {
    return toWireResponse(version, signedByFeePayer(), encoding);
}

/** The same transaction with no signature filled in, which the wire carries as 64 zero bytes. */
export function unsignedWireResponse(version: KitTransactionVersion = 1): WireResponse {
    // eslint-disable-next-line unicorn/no-null -- kit encodes a null signature as an empty slot
    return toWireResponse(version, { [FEE_PAYER]: null }, 'base64');
}

/** The signed wire bytes behind `wireResponse`, for a spec that corrupts them. */
export function wireBytes(version: KitTransactionVersion): Uint8Array {
    return toWireBytes(version, signedByFeePayer());
}

/** A `base64` response that reports no version, so the bytes alone decide it. */
export function base64WireResponse(bytes: Uint8Array): { transaction: RpcWireTransaction } {
    return { transaction: [getBase64Decoder().decode(bytes), 'base64'] as const };
}

function signedByFeePayer(): Transaction['signatures'] {
    return { [FEE_PAYER]: getBase58Encoder().encode(gen.signature(1)) as SignatureBytes };
}

function toWireBytes(version: KitTransactionVersion, signatures: Transaction['signatures']): Uint8Array {
    const messageBytes = encode(compiledMessageFor(version)) as unknown as Transaction['messageBytes'];

    return new Uint8Array(getTransactionEncoder().encode({ messageBytes, signatures }));
}

type WireResponse = { transaction: RpcWireTransaction; version: TransactionVersion };

function toWireResponse(
    version: KitTransactionVersion,
    signatures: Transaction['signatures'],
    encoding: 'base58' | 'base64',
): WireResponse {
    const decoder = encoding === 'base64' ? getBase64Decoder() : getBase58Decoder();

    return { transaction: [decoder.decode(toWireBytes(version, signatures)), encoding] as const, version };
}
