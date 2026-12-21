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

/**
 * A transaction's wire bytes and the parts of its metadata the inspector needs.
 */
export type RawTransaction = {
    /** Unix timestamp in seconds. */
    blockTime?: number | undefined;
    /** For a v2 transaction, web3.js decodes the v1 copy of the message, so `message.version` is 1. */
    message: VersionedMessage;
    /** The compiled message as the network holds it. A v2 message keeps its 0x82 version byte. */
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
    /** Wire size in bytes: the byte length of the RPC `base64` transaction, signatures included. */
    serializedSize: number;
    /** The slot that confirmed the transaction. */
    slot: number;
    transaction: TransactionMessage;
};
