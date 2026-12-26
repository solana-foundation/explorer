import type { CodamaIdl } from '@entities/idl';
import pmpIdl from '@entities/idl/mocks/codama/codama-1.0.0-ProgM6JCCvbYkfKqJYHePx4xxSUSqJp7rh8Lyv7nk7S.json';
import { PublicKey } from '@solana/web3.js';
import { describe, expect, it } from 'vitest';

import { gen } from '@/app/__fixtures__/gen';

import { EPOCH_STAKES_IDL, makeEpochStakesAccount } from '../../__fixtures__/epoch-stakes';
import { decodeCodamaAccount, matchesCodamaAccount } from '../decode-codama-account';

const PMP_IDL = pmpIdl as unknown as CodamaIdl;
const ACCOUNT = makeEpochStakesAccount();

describe('decodeCodamaAccount', () => {
    it('should decode the only account type of an IDL without a discriminator', () => {
        const decoded = decodeCodamaAccount(EPOCH_STAKES_IDL, ACCOUNT);

        expect(decoded).toMatchObject({ accountName: 'epochStakes', programName: 'epochStakesProgram' });
        expect(decoded?.args).toMatchObject([
            { name: 'epoch', value: { value: '1125' } },
            { name: 'totalStake', value: { value: '416717191152718848' } },
            { name: 'count', value: { value: '647' } },
            { name: 'supermajorityIndex', value: { value: '73' } },
            { name: 'agSlowIndex', value: { value: '57' } },
            { name: 'agFastIndex', value: { value: '130' } },
            { name: 'entries', type: 'bytes', value: { value: 'AQID' } },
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
        [
            'no discriminator matches',
            PMP_IDL,
            { data: { raw: new Uint8Array([255, 0, 0]) }, owner: new PublicKey(PMP_IDL.program.publicKey) },
        ],
        ['the IDL is malformed', { kind: 'rootNode' } as unknown as CodamaIdl, ACCOUNT],
    ])('should report no match when %s', (_case, idl, account) => {
        expect(read(idl, account)).toBe(noMatch);
    });
});

describe('matchesCodamaAccount', () => {
    it('should match an account that the IDL describes', () => {
        expect(matchesCodamaAccount(EPOCH_STAKES_IDL, ACCOUNT)).toBe(true);
    });
});
