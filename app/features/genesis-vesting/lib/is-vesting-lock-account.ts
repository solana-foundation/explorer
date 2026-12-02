import { GENESIS_PROGRAM_ADDRESS, isClaimScheduleBucketV2 } from '@explorer/decoder-genesis';
import type { Account } from '@providers/accounts';

/** Selects the vesting lock card on the account page: a Genesis-owned `ClaimScheduleBucketV2`. */
export function isVestingLockAccount(account: Account): boolean {
    if (account.owner.toBase58() !== GENESIS_PROGRAM_ADDRESS) return false;
    return Boolean(account.data.raw && isClaimScheduleBucketV2(account.data.raw));
}
