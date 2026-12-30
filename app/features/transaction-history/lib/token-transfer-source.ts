import type { TransactionWithMeta } from '@entities/transaction-data';
import type { TransferCandidate } from '@entities/transfer-instruction';
import { toKitAddress } from '@shared/lib/web3js-compat';

import type { TokenTransferSourceData } from './types';

type Web3Instruction = TransactionWithMeta['transaction']['message']['instructions'][number];

/** Maps the web3.js-shaped `TransactionWithMeta` to the kit-typed input of the token transfers card. */
export function toTokenTransferSource(tx: TransactionWithMeta): TokenTransferSourceData {
    return {
        accountAddresses: tx.transaction.message.accountKeys.map(({ pubkey }) => toKitAddress(pubkey)),
        innerInstructions: (tx.meta?.innerInstructions ?? []).map(({ index, instructions }) => ({
            index,
            instructions: instructions.map(toTransferCandidate),
        })),
        instructions: tx.transaction.message.instructions.map(toTransferCandidate),
        postTokenBalances: tx.meta?.postTokenBalances ?? [],
        preTokenBalances: tx.meta?.preTokenBalances ?? [],
    };
}

function toTransferCandidate(instruction: Web3Instruction): TransferCandidate {
    const programAddress = toKitAddress(instruction.programId);
    return 'parsed' in instruction ? { parsed: instruction.parsed, programAddress } : { programAddress };
}
