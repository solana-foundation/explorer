import type { TransactionTokenBalance } from '@entities/token-amount/@x/transaction-data';
import type { ParsedTransaction, RawInstruction } from '@explorer/parsers/transaction';
import type { TransactionVersion } from '@solana/kit';
import type {
    CompiledInnerInstruction,
    ParsedTransactionMeta,
    ParsedTransactionWithMeta,
    TransactionMessage,
    VersionedMessage,
} from '@solana/web3.js';

import type { V1TransactionConfig } from '@/app/shared/lib/v1-message-bridge';

/**
 * Message-level resource limits carried by a v1 transaction.
 *
 * v1 moves these out of Compute Budget instructions and into the message itself. `priorityFee`
 * is a total amount in lamports, unlike v0's per-compute-unit price in micro-lamports.
 */
export type TransactionConfig = V1TransactionConfig;

/**
 * A parsed transaction in the shape the transaction detail page consumes.
 *
 * Matches web3.js `ParsedTransactionWithMeta` except for two fields. The version covers v1, which
 * web3.js `TransactionVersion` cannot describe. The token balances hold exact amounts.
 */
export type TransactionWithMeta = Omit<ParsedTransactionWithMeta, 'meta' | 'version'> & {
    meta:
        | (Omit<ParsedTransactionMeta, 'postTokenBalances' | 'preTokenBalances'> & {
              postTokenBalances?: TransactionTokenBalance[];
              preTokenBalances?: TransactionTokenBalance[];
          })
        | null;
    version?: TransactionVersion | undefined;
};

type RawTransactionBase = {
    /** Unix timestamp in seconds. */
    blockTime?: number | undefined;
    messageBytes: Uint8Array;
    meta?:
        | {
              innerInstructions?: CompiledInnerInstruction[] | undefined;
              /** The lookup-table addresses of a v0 message, which account indexes count after the static keys. */
              loadedAddresses?: { readonly: string[]; writable: string[] } | undefined;
              postBalances: number[];
              preBalances: number[];
          }
        | undefined;
    /** Parsed from the same bytes. */
    parsedTransaction: ParsedTransaction<RawInstruction>;
    /**
     * Wire size in bytes: signatures plus the compiled message, as the network holds it.
     *
     * Kit's `getTransactionSize` over the decoded transaction, so it needs no per-version knowledge
     * of the envelope — v1 drops the signature-count byte that earlier versions carry.
     */
    serializedSize: number;
    /** Base58-encoded in signer order; a signer slot that has not been signed is `undefined`. */
    signatures: (string | undefined)[];
    /** The slot that confirmed the transaction. */
    slot: number;
};

/**
 * A transaction's wire bytes and the parts of its metadata the inspector needs.
 *
 * `message` and `transaction` are the web3.js views of the bytes, which web3.js can only build for
 * legacy and v0. `messageBytes` is always present, so anything that only needs the bytes — the
 * download button — works on every version. Only v1 carries a message-level `transactionConfig`,
 * and only when it sets at least one limit.
 */
export type RawTransaction = RawTransactionBase &
    (
        | {
              version: 'legacy' | 0;
              message: VersionedMessage;
              transaction: TransactionMessage;
              transactionConfig?: undefined;
          }
        | {
              version: 1;
              message?: undefined;
              transaction?: undefined;
              transactionConfig?: TransactionConfig | undefined;
          }
    );
