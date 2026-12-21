import type { Account } from '@providers/accounts';
import { useEffect, useState } from 'react';

import type { VestingLockAccount } from '../lib/decode-vesting-lock';
import { useGenesisIdl } from './use-genesis-idl';

type Decoded = { address: string; lock: VestingLockAccount | undefined };

/**
 * The account page's Genesis account, decoded as a vesting lock with the Genesis IDL: `'loading'` while the IDL
 * or the decoder loads, `undefined` when the account is not a lock, the cluster has no IDL, or the IDL or the
 * decoder failed to load. The page then shows the generic account card.
 */
export function useVestingLockAccount(account: Account): VestingLockAccount | 'loading' | undefined {
    const genesisIdl = useGenesisIdl();
    const idl = genesisIdl.status === 'loaded' ? genesisIdl.idl : undefined;
    const address = account.pubkey.toBase58();
    const raw = account.data.raw;
    const [decoded, setDecoded] = useState<Decoded>();

    useEffect(() => {
        if (!idl || !raw) return;
        let current = true;
        // Loaded on demand: only Genesis accounts need the Codama parser, which is large.
        import('../lib/decode-vesting-lock').then(
            ({ decodeVestingLock }) => {
                if (current) setDecoded({ address, lock: decodeVestingLock(idl, raw) });
            },
            // The account page then shows the generic card instead of loading forever.
            () => {
                if (current) setDecoded({ address, lock: undefined });
            },
        );
        return () => {
            current = false;
        };
    }, [address, idl, raw]);

    if (genesisIdl.status === 'missing' || genesisIdl.status === 'error' || !raw) return undefined;
    // A refresh of the same account keeps its previous result on screen for the moment the new bytes take to
    // decode. Another account must never show this one's lock, so it waits.
    if (decoded?.address !== address) return 'loading';
    return decoded.lock;
}
