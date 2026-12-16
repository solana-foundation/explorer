import type { TransactionAccount } from '@explorer/parsers/transaction';
import type { ParsedMessageAccount } from '@solana/web3.js';

import { toKitAddress } from '@/app/shared/lib/web3js-compat';

/** Maps a provider account key to the kit account. web3.js types `source` as optional, so absent means static. */
export function toTransactionAccount(account: ParsedMessageAccount): TransactionAccount {
    return {
        address: toKitAddress(account.pubkey),
        signer: account.signer,
        source: account.source === 'lookupTable' ? 'lookupTable' : 'static',
        writable: account.writable,
    };
}
