import { type Account } from '@providers/accounts';
import { useEffect, useState } from 'react';

import { type VestingLockAccount } from '../lib/decode-vesting-lock';
import { useGenesisIdl } from './use-genesis-idl';

type Decoded = { lock: VestingLockAccount | undefined };

/**
 * The account page's Genesis account, decoded as a vesting lock with the Genesis IDL: `'loading'` while the IDL
 * or the decoder loads, `undefined` when the account is not a lock or the cluster has no IDL.
 */
export function useVestingLockAccount(account: Account): VestingLockAccount | 'loading' | undefined {
    const genesisIdl = useGenesisIdl();
    const idl = genesisIdl.status === 'loaded' ? genesisIdl.idl : undefined;
    const raw = account.data.raw;
    const [decoded, setDecoded] = useState<Decoded>();

    useEffect(() => {
        if (!idl || !raw) return;
        let current = true;
        // Loaded on demand: only Genesis accounts need the Codama parser, which is large.
        import('../lib/decode-vesting-lock').then(({ decodeVestingLock }) => {
            if (current) setDecoded({ lock: decodeVestingLock(idl, raw) });
        });
        return () => {
            current = false;
        };
    }, [idl, raw]);

    if (genesisIdl.status === 'missing' || !raw) return undefined;
    // A refresh hands over new bytes; the previous result stays on screen for the moment they take to decode.
    if (!decoded) return 'loading';
    return decoded.lock;
}
