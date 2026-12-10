import type { TokenAmount } from '@entities/token-amount';
import type { MemoDisplayText } from '@entities/transaction-data';
import type { ParsedInstruction, PartiallyDecodedInstruction } from '@solana/web3.js';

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

export function isParsedInstruction(
    instruction: ParsedInstruction | PartiallyDecodedInstruction,
): instruction is ParsedInstruction {
    return 'parsed' in instruction;
}
