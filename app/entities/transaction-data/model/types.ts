import type { TransactionTokenBalance } from '@entities/token-amount/@x/transaction-data';
import type { ParsedTransaction, RawInstruction } from '@explorer/parsers/transaction';
import type {
    CompiledInnerInstruction,
    ParsedTransactionMeta,
    ParsedTransactionWithMeta,
    TransactionMessage,
    VersionedMessage,
} from '@solana/web3.js';

/**
 * A parsed transaction in the shape the transaction detail page consumes.
 *
 * Matches web3.js `ParsedTransactionWithMeta` except for the token balances, which hold exact amounts.
 * The web3.js type stays until the detail page reads kit types (HOO-1174).
 */
export type TransactionWithMeta = Omit<ParsedTransactionWithMeta, 'meta'> & {
    meta:
        | (Omit<ParsedTransactionMeta, 'postTokenBalances' | 'preTokenBalances'> & {
              postTokenBalances?: TransactionTokenBalance[];
              preTokenBalances?: TransactionTokenBalance[];
          })
        | null;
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
    /** The slot that confirmed the transaction. */
    slot: number;
};

/**
 * A transaction's wire bytes and the parts of its metadata the inspector needs.
 */
export type RawTransaction = RawTransactionBase & {
    message: VersionedMessage;
    transaction: TransactionMessage;
};
