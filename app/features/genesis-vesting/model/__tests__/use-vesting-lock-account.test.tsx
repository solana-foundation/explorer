import type { Account } from '@providers/accounts';
import { PublicKey } from '@solana/web3.js';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fromBase64, toBuffer } from '@/app/shared/lib/bytes';

import { decodeLock, GENESIS_IDL } from '../../__tests__/__fixtures__/genesis-idl';
import { ADVISORS_LOCK, TEAM_LOCK } from '../../__tests__/__fixtures__/lock-accounts';
import { GENESIS_PROGRAM_ADDRESS } from '../../lib/program-id';
import type { GenesisIdl } from '../use-genesis-idl';
import { useVestingLockAccount } from '../use-vesting-lock-account';

const mock = vi.hoisted(() => ({ idl: { status: 'loading' } as unknown }));

vi.mock('../use-genesis-idl', () => ({ useGenesisIdl: () => mock.idl }));

describe('useVestingLockAccount', () => {
    beforeEach(() => {
        mock.idl = { idl: GENESIS_IDL, status: 'loaded' } satisfies GenesisIdl;
    });

    it('should be loading while the Genesis IDL loads', () => {
        mock.idl = { status: 'loading' } satisfies GenesisIdl;

        expect(renderHook(() => useVestingLockAccount(account(TEAM_LOCK))).result.current).toBe('loading');
    });

    it('should decode a lock with the IDL', async () => {
        const { result } = renderHook(() => useVestingLockAccount(account(TEAM_LOCK)));

        await waitFor(() => expect(result.current).toEqual(decodeLock(TEAM_LOCK)));
    });

    it('should return undefined for a Genesis account that is not a lock', async () => {
        const data = fromBase64(TEAM_LOCK.base64);
        data[0] = 18;
        const { result } = renderHook(() => useVestingLockAccount(account(TEAM_LOCK, data)));

        await waitFor(() => expect(result.current).toBeUndefined());
    });

    it('should return undefined when the cluster has no Genesis IDL', () => {
        mock.idl = { status: 'missing' } satisfies GenesisIdl;

        expect(renderHook(() => useVestingLockAccount(account(TEAM_LOCK))).result.current).toBeUndefined();
    });

    it('should fall back to the generic card when the Genesis IDL failed to load, not load forever', () => {
        mock.idl = { retry: () => undefined, status: 'error' } satisfies GenesisIdl;

        expect(renderHook(() => useVestingLockAccount(account(TEAM_LOCK))).result.current).toBeUndefined();
    });

    it('should never show the previous account’s lock for another account', async () => {
        const { rerender, result } = renderHook(({ shown }) => useVestingLockAccount(shown), {
            initialProps: { shown: account(TEAM_LOCK) },
        });
        await waitFor(() => expect(result.current).toEqual(decodeLock(TEAM_LOCK)));

        rerender({ shown: account(ADVISORS_LOCK) });

        expect(result.current).toBe('loading');
        await waitFor(() => expect(result.current).toEqual(decodeLock(ADVISORS_LOCK)));
    });

    it('should keep the lock on screen while a refresh of the same account decodes', async () => {
        const { rerender, result } = renderHook(({ shown }) => useVestingLockAccount(shown), {
            initialProps: { shown: account(TEAM_LOCK) },
        });
        await waitFor(() => expect(result.current).toEqual(decodeLock(TEAM_LOCK)));

        // A refresh hands the page new bytes for the same address.
        rerender({ shown: account(TEAM_LOCK) });

        expect(result.current).toEqual(decodeLock(TEAM_LOCK));
    });
});

function account(fixture: { address: string; base64: string }, data = fromBase64(fixture.base64)): Account {
    return {
        data: { raw: toBuffer(data) },
        executable: false,
        lamports: 1,
        owner: new PublicKey(GENESIS_PROGRAM_ADDRESS),
        pubkey: new PublicKey(fixture.address),
        space: data.length,
    } as Account;
}
