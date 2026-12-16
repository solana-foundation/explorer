import { gen } from '@__fixtures__/gen';
import type { Account } from '@providers/accounts';
import { PublicKey } from '@solana/web3.js';
import { describe, expect, it } from 'vitest';

import { isGenesisAccount } from '../is-genesis-account';
import { GENESIS_PROGRAM_ADDRESS } from '../program-id';

describe('isGenesisAccount', () => {
    it('should accept an account Genesis owns', () => {
        expect(isGenesisAccount(account(GENESIS_PROGRAM_ADDRESS))).toBe(true);
    });

    it('should reject an account another program owns', () => {
        expect(isGenesisAccount(account(gen.address(1)))).toBe(false);
    });
});

function account(owner: string): Account {
    return {
        data: { raw: new Uint8Array(8) },
        executable: false,
        lamports: 1,
        owner: new PublicKey(owner),
        pubkey: gen.publicKey(0),
        space: 8,
    } as Account;
}
