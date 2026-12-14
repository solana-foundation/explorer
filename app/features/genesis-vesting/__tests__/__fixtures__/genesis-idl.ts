import { type RootNode } from 'codama';

import { fromBase64 } from '@/app/shared/lib/bytes';

import { decodeVestingLock, type VestingLockAccount } from '../../lib/decode-vesting-lock';
import idl from './genesis-idl.json';

/**
 * The Genesis IDL published on devnet through Program Metadata (PMP account
 * 84zTuAQyxS1X3CseT9ddL1TWHHRAGwQhtnvoGA2oXkB4, 2026-12-11), trimmed to the `claimScheduleBucketV2` account and
 * the types it uses. Its `key` enum still lists every account, so the discriminator is the real one.
 */
export const GENESIS_IDL = idl as unknown as RootNode;

/** Decodes a lock fixture, or its bytes after a test changed them; throws if they are not a lock. */
export function decodeLock(fixture: { base64: string } | Uint8Array): VestingLockAccount {
    const lock = decodeVestingLock(GENESIS_IDL, fixture instanceof Uint8Array ? fixture : fromBase64(fixture.base64));
    if (!lock) throw new Error('fixture did not decode as a vesting lock');
    return lock;
}
