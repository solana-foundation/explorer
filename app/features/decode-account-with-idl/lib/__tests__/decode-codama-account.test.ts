import type { CodamaIdl } from '@entities/idl';
import whirlpoolIdl from '@entities/idl/mocks/codama/whirlpool@0.30.1.json';
import { address, getAddressEncoder, getStructEncoder, getU16Encoder } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { describe, expect, it } from 'vitest';

import { gen } from '@/app/__fixtures__/gen';
import { concatBytes } from '@/app/shared/lib/bytes';

import { EPOCH_STAKES_ENTRIES, EPOCH_STAKES_IDL, makeEpochStakesAccount } from '../../__fixtures__/epoch-stakes';
import { decodeCodamaAccount, matchesCodamaAccount } from '../decode-codama-account';

/** Declares several account types, each with its own discriminator. */
const WHIRLPOOL_IDL = whirlpoolIdl as unknown as CodamaIdl;
const FEE_TIER_DISCRIMINATOR = new Uint8Array([56, 75, 159, 76, 142, 68, 190, 105]);
const WHIRLPOOLS_CONFIG = gen.address(1);
const FEE_TIER_FIELDS = getStructEncoder([
    ['whirlpoolsConfig', getAddressEncoder()],
    ['tickSpacing', getU16Encoder()],
    ['defaultFeeRate', getU16Encoder()],
]).encode({ defaultFeeRate: 3000, tickSpacing: 64, whirlpoolsConfig: address(WHIRLPOOLS_CONFIG) });
const ACCOUNT = makeEpochStakesAccount();

describe('decodeCodamaAccount', () => {
    it('should decode the only account type of an IDL without a discriminator', () => {
        const decoded = decodeCodamaAccount(EPOCH_STAKES_IDL, ACCOUNT);
        const [first, second, third] = EPOCH_STAKES_ENTRIES;

        expect(decoded).toMatchObject({ accountName: 'epochStakes', programName: 'epochStakesProgram' });
        expect(decoded?.args).toMatchObject([
            { name: 'epoch', type: 'u64', value: { value: '1125' } },
            { name: 'totalStake', type: 'u64', value: { value: '44636114244154798' } },
            { name: 'count', type: 'u16', value: { value: '3' } },
            { name: 'supermajorityIndex', type: 'u16', value: { value: '1' } },
            { name: 'agSlowIndex', type: 'u16', value: { value: '1' } },
            { name: 'agFastIndex', type: 'u16', value: { value: '2' } },
            {
                children: [
                    { name: '#0', type: 'u64', value: { value: String(first.stake) } },
                    { name: '#1', type: 'u64', value: { value: String(second.stake) } },
                    { name: '#2', type: 'u64', value: { value: String(third.stake) } },
                ],
                name: 'stakes',
                type: 'Vec<u64>',
            },
            {
                children: [
                    { name: '#0', type: 'Pubkey', value: { address: first.address } },
                    { name: '#1', type: 'Pubkey', value: { address: second.address } },
                    { name: '#2', type: 'Pubkey', value: { address: third.address } },
                ],
                name: 'addresses',
                type: 'Vec<Pubkey>',
            },
        ]);
    });

    it('should read as many stakes and addresses as the count field says', () => {
        const decoded = decodeCodamaAccount(EPOCH_STAKES_IDL, makeEpochStakesAccount({ entries: [] }));

        expect(decoded?.args).toMatchObject([
            { name: 'epoch' },
            { name: 'totalStake', value: { value: '0' } },
            { name: 'count', value: { value: '0' } },
            { name: 'supermajorityIndex' },
            { name: 'agSlowIndex' },
            { name: 'agFastIndex' },
            { kind: 'empty', name: 'stakes', type: 'Vec<u64>' },
            { kind: 'empty', name: 'addresses', type: 'Vec<Pubkey>' },
        ]);
    });

    it('should pick the account type whose discriminator matches when the IDL declares several', () => {
        const decoded = decodeCodamaAccount(WHIRLPOOL_IDL, whirlpoolAccount(FEE_TIER_DISCRIMINATOR));

        expect(decoded).toMatchObject({ accountName: 'feeTier', programName: 'whirlpool' });
        expect(decoded?.args).toMatchObject([
            { name: 'whirlpoolsConfig', value: { address: WHIRLPOOLS_CONFIG } },
            { name: 'tickSpacing', value: { value: '64' } },
            { name: 'defaultFeeRate', value: { value: '3000' } },
        ]);
    });

    it('should return undefined when the data is shorter than the account type', () => {
        const account = { ...ACCOUNT, data: { raw: new Uint8Array([1, 2, 3]) } };

        expect(decodeCodamaAccount(EPOCH_STAKES_IDL, account)).toBeUndefined();
    });
});

describe.each([
    ['matchesCodamaAccount', matchesCodamaAccount, false],
    ['decodeCodamaAccount', decodeCodamaAccount, undefined],
])('%s without a match', (_, read, noMatch) => {
    it.each([
        ['the account has no raw data', EPOCH_STAKES_IDL, { ...ACCOUNT, data: {} }],
        ['the account is empty', EPOCH_STAKES_IDL, { ...ACCOUNT, data: { raw: new Uint8Array() } }],
        ['another program owns the account', EPOCH_STAKES_IDL, { ...ACCOUNT, owner: gen.publicKey(1) }],
        ['no discriminator matches', WHIRLPOOL_IDL, whirlpoolAccount(new Uint8Array(8).fill(255))],
        ['the IDL is malformed', { kind: 'rootNode' } as unknown as CodamaIdl, ACCOUNT],
    ])('should report no match when %s', (_case, idl, account) => {
        expect(read(idl, account)).toBe(noMatch);
    });
});

describe('matchesCodamaAccount', () => {
    it('should match an account that the IDL describes', () => {
        expect(matchesCodamaAccount(EPOCH_STAKES_IDL, ACCOUNT)).toBe(true);
    });

    it('should match an account by its discriminator', () => {
        expect(matchesCodamaAccount(WHIRLPOOL_IDL, whirlpoolAccount(FEE_TIER_DISCRIMINATOR))).toBe(true);
    });
});

function whirlpoolAccount(discriminator: Uint8Array) {
    return {
        data: { raw: concatBytes(discriminator, Uint8Array.from(FEE_TIER_FIELDS)) },
        owner: new PublicKey(WHIRLPOOL_IDL.program.publicKey),
    };
}
