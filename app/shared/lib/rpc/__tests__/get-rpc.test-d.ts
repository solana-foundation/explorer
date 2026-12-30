import { type Address, address, type Lamports, type Rpc, type Signature, type SolanaRpcApi } from '@solana/kit';
import { describe, expectTypeOf, it } from 'vitest';

import { createAbortableRpc, getRpc, type RpcTarget } from '../get-rpc';
import type { RpcProvider, RpcProviderName } from '../providers';

const OWNER = address('11111111111111111111111111111111');
const PROGRAM = { programId: address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') };
const SIGNATURE = '1'.repeat(64) as Signature;

const rpc = getRpc({ provider: 'default', url: 'https://devnet.rpc.address' });

describe('getRpc', () => {
    // Compared with the kit type itself: a weaker `SolanaRpc` alias would still equal itself.
    it('should return the client type of kit for a target', () => {
        expectTypeOf(rpc).toEqualTypeOf<Rpc<SolanaRpcApi>>();
    });

    it('should return the client type of kit for a URL', () => {
        expectTypeOf(getRpc('https://devnet.rpc.address')).toEqualTypeOf<Rpc<SolanaRpcApi>>();
    });

    it('should refuse the name of an unknown provider', () => {
        // @ts-expect-error -- not a key of PROVIDERS
        getRpc({ provider: 'unknown', url: 'https://devnet.rpc.address' });
    });

    it('should refuse a target without a provider', () => {
        // @ts-expect-error -- only a bare URL gets the default provider
        getRpc({ url: 'https://devnet.rpc.address' });
    });
});

describe('createAbortableRpc', () => {
    it('should return the client type of kit', () => {
        expectTypeOf(createAbortableRpc).returns.toEqualTypeOf<Rpc<SolanaRpcApi>>();
    });
});

describe('RpcTarget', () => {
    it('should hold a named provider and a URL', () => {
        expectTypeOf<RpcTarget>().toEqualTypeOf<{ provider: RpcProviderName; url: string }>();
    });
});

describe('getTokenAccountsByOwner', () => {
    it('should infer parsed accounts from the jsonParsed encoding', () => {
        const request = rpc.getTokenAccountsByOwner(OWNER, PROGRAM, {
            commitment: 'processed',
            encoding: 'jsonParsed',
        });
        const tokenAccount = expectTypeOf(request.send).returns.resolves.toHaveProperty('value').items;
        const data = tokenAccount.toHaveProperty('account').toHaveProperty('data');

        tokenAccount.toHaveProperty('pubkey').toEqualTypeOf<Address>();
        data.toHaveProperty('parsed').toHaveProperty('info').toHaveProperty('mint').toEqualTypeOf<Address>();
    });

    it('should infer encoded accounts from the base64 encoding', () => {
        const request = rpc.getTokenAccountsByOwner(OWNER, PROGRAM, { encoding: 'base64' });
        const tokenAccount = expectTypeOf(request.send).returns.resolves.toHaveProperty('value').items;
        const data = tokenAccount.toHaveProperty('account').toHaveProperty('data');

        data.toHaveProperty(1).toEqualTypeOf<'base64'>();
        data.not.toHaveProperty('parsed');
    });

    it('should refuse an unknown encoding', () => {
        // @ts-expect-error -- not an encoding of the RPC
        rpc.getTokenAccountsByOwner(OWNER, PROGRAM, { encoding: 'yaml' });
    });
});

describe('getProgramAccounts', () => {
    it('should infer a plain list without withContext', () => {
        const request = rpc.getProgramAccounts(OWNER, { encoding: 'base64' });
        expectTypeOf(request.send).returns.resolves.items.toHaveProperty('pubkey').toEqualTypeOf<Address>();
    });

    it('should infer a list inside a context with withContext', () => {
        const request = rpc.getProgramAccounts(OWNER, { encoding: 'base64', withContext: true });
        const account = expectTypeOf(request.send).returns.resolves.toHaveProperty('value').items;

        account.toHaveProperty('pubkey').toEqualTypeOf<Address>();
    });
});

describe('getSupply', () => {
    it('should infer lamports', () => {
        const request = rpc.getSupply({ commitment: 'finalized', excludeNonCirculatingAccountsList: true });
        const supply = expectTypeOf(request.send).returns.resolves.toHaveProperty('value');

        supply.toHaveProperty('circulating').toEqualTypeOf<Lamports>();
        supply.toHaveProperty('total').toEqualTypeOf<Lamports>();
    });
});

describe('getVoteAccounts', () => {
    it.each(['current', 'delinquent'] as const)('should infer the stake of the %s accounts', list => {
        const request = rpc.getVoteAccounts({ commitment: 'confirmed' });
        const account = expectTypeOf(request.send).returns.resolves.toHaveProperty(list).items;

        account.toHaveProperty('activatedStake').toEqualTypeOf<bigint>();
    });
});

describe('getTransaction', () => {
    it('should infer a nullable transaction', () => {
        const request = rpc.getTransaction(SIGNATURE, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 });
        const transaction = expectTypeOf(request.send).returns.resolves;

        transaction.toBeNullable();
        transaction.exclude<null>().toHaveProperty('slot').toEqualTypeOf<bigint>();
    });
});

describe('RpcProvider', () => {
    it('should accept only the names of RPC methods', () => {
        expectTypeOf<keyof RpcProvider>().toEqualTypeOf<keyof SolanaRpcApi>();
    });

    it('should name every provider with a literal', () => {
        expectTypeOf<RpcProviderName>().toEqualTypeOf<'adapting' | 'default'>();
    });
});
