import type { Account } from '@providers/accounts';

import { GENESIS_PROGRAM_ADDRESS } from './program-id';

/**
 * Whether the account page should ask the Genesis IDL what an account is. Only the IDL can tell a vesting lock
 * from Genesis's other accounts, so this checks the owner alone; `useVestingLockAccount` decodes it.
 */
export function isGenesisAccount(account: Account): boolean {
    return account.owner.toBase58() === GENESIS_PROGRAM_ADDRESS;
}
