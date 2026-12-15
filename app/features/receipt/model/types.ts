import type { TokenAmount, TransactionTokenBalance } from '@entities/token-amount';
import type { MemoDisplayText } from '@entities/transaction-data';
import type { TransactionInstructionSource, TransferCandidate } from '@entities/transfer-instruction';
import type { RpcParsedInstruction } from '@explorer/parsers/transaction';
import type { Address } from '@solana/kit';

/** The parts of a transaction that a receipt reads. */
export type ReceiptSource = TransactionInstructionSource & {
    /** Indexed by `TransactionTokenBalance.accountIndex`. */
    accountAddresses: readonly Address[];
    /** Unix timestamp in seconds. */
    blockTime: number | undefined;
    /** In lamports. */
    fee: number | undefined;
    memo: MemoDisplayText | undefined;
    postTokenBalances: readonly TransactionTokenBalance[];
};

export type Transfer<Total> = {
    receiver: string;
    sender: string;
    total: Total;
};

export type BaseReceipt<Total> = {
    sender: string;
    receiver: string;
    date: number;
    fee: number;
    total: Total;
    memo?: MemoDisplayText | undefined;
    transfers?: Transfer<Total>[] | undefined;
};

/** `total` is in lamports. */
export type ReceiptSol = BaseReceipt<number> & {
    type: 'sol';
};

export type ReceiptToken = BaseReceipt<TokenAmount> & {
    type: 'token';
    mint: string | undefined;
    symbol: string | undefined;
    logoURI: string | undefined;
};

export type Receipt = ReceiptSol | ReceiptToken;

export function isTokenReceipt(receipt: Receipt): receipt is ReceiptToken {
    return receipt.type === 'token';
}

export function isParsedInstruction(instruction: TransferCandidate): instruction is RpcParsedInstruction {
    return 'parsed' in instruction;
}
