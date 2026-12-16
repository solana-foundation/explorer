import type { RpcParsedInstruction } from '@explorer/parsers/transaction';
import type { Address } from '@solana/kit';

/** An instruction as transfer detection reads it. Kit `RawInstruction` and `RpcParsedInstruction` both fit. */
export type TransferCandidate = RpcParsedInstruction | { programAddress: Address };

/** The instruction-bearing part of a transaction. Inner instructions are grouped by their top-level index. */
export type TransactionInstructionSource = {
    instructions: readonly TransferCandidate[];
    innerInstructions: readonly { index: number; instructions: readonly TransferCandidate[] }[];
};

export type TokenTransferParsed =
    | {
          type: 'transferChecked';
          info: {
              source?: string;
              destination?: string;
              authority?: string;
              mint?: string;
              tokenAmount?: {
                  uiAmountString?: string | null;
                  amount?: string;
                  decimals?: number;
              };
          };
      }
    | {
          type: 'transfer2';
          info: {
              source?: string;
              destination?: string;
              authority?: string;
              mint?: string;
              tokenAmount?: {
                  uiAmountString?: string | null;
                  amount?: string;
                  decimals?: number;
              };
          };
      }
    | {
          type: 'transfer';
          info: {
              amount?: string;
              source?: string;
              destination?: string;
              authority?: string;
          };
      };

export type SolTransferParsed =
    | {
          type: 'transfer';
          info: {
              source?: string;
              destination?: string;
              lamports?: number;
          };
      }
    | {
          type: 'transferWithSeed';
          info: {
              source?: string;
              sourceBase?: string;
              sourceSeed?: string;
              sourceOwner?: string;
              destination?: string;
              lamports?: number;
          };
      };

export type TokenTransferInstruction = RpcParsedInstruction & { parsed: TokenTransferParsed };

export type SolTransferInstruction = RpcParsedInstruction & { parsed: SolTransferParsed };
