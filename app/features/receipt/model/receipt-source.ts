import type { TransactionWithMeta } from '@entities/transaction-data';
import type { TransferCandidate } from '@entities/transfer-instruction';
import { toKitAddress } from '@explorer/parsers/compat';

import { extractMemoFromTransaction } from './memo';
import type { ReceiptSourceData } from './types';

type Web3Instruction = TransactionWithMeta['transaction']['message']['instructions'][number];

/** Maps the web3.js-shaped `TransactionWithMeta` to the kit-typed input of the receipt model. */
export function toReceiptSource(tx: TransactionWithMeta): ReceiptSourceData {
    return {
        accountAddresses: tx.transaction.message.accountKeys.map(({ pubkey }) => toKitAddress(pubkey)),
        blockTime: tx.blockTime ?? undefined,
        fee: tx.meta?.fee,
        innerInstructions: (tx.meta?.innerInstructions ?? []).map(({ index, instructions }) => ({
            index,
            instructions: instructions.map(toTransferCandidate),
        })),
        instructions: tx.transaction.message.instructions.map(toTransferCandidate),
        // The memo reader of the transaction-data entity takes the web3.js transaction.
        memo: extractMemoFromTransaction(tx),
        postTokenBalances: tx.meta?.postTokenBalances ?? [],
    };
}

function toTransferCandidate(instruction: Web3Instruction): TransferCandidate {
    const programAddress = toKitAddress(instruction.programId);
    return 'parsed' in instruction ? { parsed: instruction.parsed, programAddress } : { programAddress };
}
