import type {
    Address,
    CompiledTransactionMessage,
    CompiledTransactionMessageWithLifetime,
    Signature,
} from '@solana/kit';

import type { SIGNATURE_SCHEME } from './constants.js';
import type { TransactionId } from './transaction-id.js';

export type TransactionVersion = 'legacy' | 0 | 1 | 2;

/** A compiled message as decoded from wire bytes: the message plus its lifetime token. */
export type CompiledMessage = CompiledTransactionMessage & CompiledTransactionMessageWithLifetime;

/**
 * The version as an RPC client returns it, before `normalizeVersion` checks it.
 * `null` means the response has no `version` field, because the request omitted `maxSupportedTransactionVersion`.
 * A bigint is accepted defensively, since older kit versions can return it.
 */
export type RpcTransactionVersion = 'legacy' | number | bigint | null;

export type AddressTableLookup = {
    accountKey: Address;
    readonlyIndexes: readonly number[];
    writableIndexes: readonly number[];
};

export type TransactionAccount = {
    address: Address;
    signer: boolean;
    writable: boolean;
    source: 'static' | 'lookupTable';
    /** The lookup table this address came from, when the encoding reports it. v0 only. */
    lookupTableAddress?: Address;
};

/** The RPC's own decode, under `jsonParsed` encoding only. The RPC sends no account list or data with it. */
export type RpcParsedInstruction = { programAddress: Address; parsed: unknown };

export type RawInstruction = {
    programAddress: Address;
    accounts: readonly TransactionAccount[];
    data: Uint8Array;
};

export type TransactionInstruction = RawInstruction | RpcParsedInstruction;

/**
 * A signer's signature with its SIMD-0759 scheme. Legacy, v0 and v1 signers always sign with Ed25519.
 * An ML-DSA-44 entry carries the public key and bump that its signer address derives from.
 */
export type TypedSignature =
    | { scheme: typeof SIGNATURE_SCHEME.ed25519; signature: Signature }
    | { scheme: typeof SIGNATURE_SCHEME.mlDsa44; bump: number; mlDsaPublicKey: Uint8Array; signature: Uint8Array };

/** A u64 on the wire, so bigint keeps every value exact. */
export type PriorityFeeLamports = bigint;

export type TransactionConfig = {
    computeUnitLimit?: number;
    heapSize?: number;
    loadedAccountsDataSizeLimit?: number;
    /** A total, in lamports. Legacy and v0 have no equivalent: they price per compute unit. */
    priorityFeeLamports?: PriorityFeeLamports;
};

type TransactionBase<TInstruction extends TransactionInstruction> = {
    accounts: readonly TransactionAccount[];
    instructions: readonly TInstruction[];
    numSignerAccounts: number;
    /** Recent blockhash or durable nonce. */
    lifetimeSpecifier: string;
    /**
     * Depends on the source:
     * - wire bytes: `signatures[i]` maps to `accounts[i]`, `undefined` means that signer has not signed
     * - json, jsonParsed: the RPC strings, in the order given
     * - message without signatures: `[]`
     */
    signatures: readonly (TypedSignature | undefined)[];
};

/** `TInstruction` is {@link RawInstruction} when parsed from a compiled message. */
export type ParsedTransaction<TInstruction extends TransactionInstruction = TransactionInstruction> =
    | (TransactionBase<TInstruction> & { version: 'legacy' })
    | (TransactionBase<TInstruction> & {
          version: 0;
          /** `undefined` means the response did not report the tables. `[]` means none. */
          addressTableLookups?: readonly AddressTableLookup[];
          /** Loaded addresses missing from every listed lookup table. Absent when the encoding omits them. */
          unmatchedLookupTableAddresses?: readonly Address[];
          /** Lookup table indexes that no loaded address fills. Absent when the encoding omits the tables. */
          unmatchedLookupTableIndexes?: readonly AddressTableLookup[];
      })
    | (TransactionBase<TInstruction> & {
          version: 1;
          /** `{}` when the config mask declares no limits. */
          config: TransactionConfig;
      })
    | (TransactionBase<TInstruction> & {
          version: 2;
          /** `{}` when the config mask declares no limits. */
          config: TransactionConfig;
          /** Set when parsed from wire bytes. `json` and `jsonParsed` carry no message bytes to hash. */
          transactionId?: TransactionId;
      });

/**
 * `loadedAddresses` is RPC-shaped: plain strings, because that is what every caller holds.
 * The constructors widen it to `Address` before resolution.
 * kit's own `LoadedAddresses` type is `Address[]`, so it is assignable here too.
 * A v0 message that lists lookup table slots requires it. Empty lists mean the tables loaded nothing.
 */
export type FromMessageOptions = {
    loadedAddresses?: { readonly: readonly string[]; writable: readonly string[] } | null | undefined;
    signatures?: readonly (string | undefined)[];
};

/**
 * The part of a `getTransaction` or `getBlock` response that ParsedTransaction needs.
 *
 * Declared structurally, not derived from kit's overloaded `GetTransactionApi`. That type resolves to
 * whichever overload is declared last, whatever encoding was requested.
 */
export type RpcTransactionResponse = {
    meta?: {
        loadedAddresses?: { readonly: readonly string[]; writable: readonly string[] } | null;
        // An all-optional type with no index signature rejects kit's meta, which carries many more fields.
        readonly [key: string]: unknown;
    } | null;
    transaction: RpcWireTransaction | RpcJsonTransaction | RpcJsonParsedTransaction;
    version?: RpcTransactionVersion;
};

export type RpcTransactionConfig = {
    computeUnitLimit: number | null;
    heapSize: number | null;
    loadedAccountsDataSizeLimit: number | null;
    priorityFee: PriorityFeeLamports | null;
};

/** `encoding: 'base64' | 'base58'`. A `[data, encoding]` pair. */
export type RpcWireTransaction = readonly [string, 'base58' | 'base64'];

type RpcAddressTableLookup = {
    accountKey: string;
    readonlyIndexes: readonly number[];
    writableIndexes: readonly number[];
};

/** `encoding: 'json'`. The compiled message, with a header and instructions addressed by index. */
export type RpcJsonTransaction = {
    message: {
        accountKeys: readonly string[];
        addressTableLookups?: readonly RpcAddressTableLookup[];
        header: {
            numReadonlySignedAccounts: number;
            numReadonlyUnsignedAccounts: number;
            numRequiredSignatures: number;
        };
        instructions: readonly { accounts: readonly number[]; data: string; programIdIndex: number }[];
        recentBlockhash: string;
        transactionConfig?: RpcTransactionConfig;
    };
    signatures: readonly string[];
};

/** `encoding: 'jsonParsed'`. No header. The RPC resolved every account role and may have decoded the data. */
export type RpcJsonParsedTransaction = {
    message: {
        accountKeys: readonly {
            pubkey: string;
            signer: boolean;
            source: 'lookupTable' | 'transaction';
            writable: boolean;
        }[];
        addressTableLookups?: readonly RpcAddressTableLookup[];
        instructions: readonly (
            | { accounts: readonly string[]; data: string; programId: string }
            | { parsed: unknown; program: string; programId: string }
        )[];
        recentBlockhash: string;
        transactionConfig?: RpcTransactionConfig;
    };
    signatures: readonly string[];
};
