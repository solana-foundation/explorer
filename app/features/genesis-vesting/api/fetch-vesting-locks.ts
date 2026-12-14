import { getRpc } from '@entities/cluster';
import { type Address, type Base58EncodedBytes, getBase58Decoder, getBase64Encoder } from '@solana/kit';
import { type RootNode } from 'codama';

import { type VestingLockAccount } from '../lib/decode-vesting-lock';
import { GENESIS_PROGRAM_ADDRESS } from '../lib/program-id';

export type FetchedVestingLock = { address: Address; account: VestingLockAccount };

/**
 * Fetches every vesting lock of a mint in one filtered `getProgramAccounts` call and decodes them with the Genesis
 * IDL, which also supplies the filters. Vested amounts grow with time, so callers evaluate the decoded locks with
 * `readVestingLock` at render time.
 */
export async function fetchVestingLocks(url: string, mint: Address, idl: RootNode): Promise<FetchedVestingLock[]> {
    // Loaded on demand: the lookup runs on mint pages only, and the Codama codecs are large.
    const [{ decodeVestingLock }, { getVestingLockFilters }] = await Promise.all([
        import('../lib/decode-vesting-lock'),
        import('../lib/vesting-lock-filters'),
    ]);
    const { discriminator, mintOffset } = getVestingLockFilters(idl);
    const accounts = await getRpc(url)
        .getProgramAccounts(GENESIS_PROGRAM_ADDRESS, {
            encoding: 'base64',
            filters: [
                {
                    memcmp: {
                        bytes: getBase58Decoder().decode(discriminator.bytes) as Base58EncodedBytes,
                        encoding: 'base58',
                        offset: BigInt(discriminator.offset),
                    },
                },
                {
                    memcmp: {
                        bytes: mint as string as Base58EncodedBytes,
                        encoding: 'base58',
                        offset: BigInt(mintOffset),
                    },
                },
            ],
        })
        .send();

    const base64 = getBase64Encoder();
    return accounts.flatMap(({ pubkey, account }) => {
        const lock = decodeVestingLock(idl, base64.encode(account.data[0]));
        return lock ? [{ account: lock, address: pubkey }] : [];
    });
}
