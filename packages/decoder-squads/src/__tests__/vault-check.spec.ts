import { describe, expect, it } from 'vitest';

import { parseSquadsVaultCheckResponse } from '../vault-check';

const MULTISIG = 'Msig111111111111111111111111111111111111111';

describe('parseSquadsVaultCheckResponse', () => {
    it('should parse a v3 vault', () => {
        expect(parseSquadsVaultCheckResponse({ isSquad: true, multisig: MULTISIG, version: 'v3' })).toEqual({
            isSquad: true,
            multisig: MULTISIG,
            version: 'v3',
        });
    });

    it('should parse a v4 vault', () => {
        expect(parseSquadsVaultCheckResponse({ isSquad: true, multisig: MULTISIG, version: 'v4' })).toEqual({
            isSquad: true,
            multisig: MULTISIG,
            version: 'v4',
        });
    });

    it('should drop the fields of a vault body beyond isSquad, multisig and version', () => {
        expect(
            parseSquadsVaultCheckResponse({ isSquad: true, multisig: MULTISIG, threshold: 2, version: 'v4' }),
        ).toStrictEqual({ isSquad: true, multisig: MULTISIG, version: 'v4' });
    });

    it('should parse a vault with a null error as a vault', () => {
        expect(
            parseSquadsVaultCheckResponse({ error: null, isSquad: true, multisig: MULTISIG, version: 'v4' }),
        ).toEqual({ isSquad: true, multisig: MULTISIG, version: 'v4' });
    });

    it('should parse an address that is not a vault', () => {
        expect(parseSquadsVaultCheckResponse({ isSquad: false, version: '' })).toEqual({ isSquad: false });
    });

    it('should parse an error body', () => {
        expect(parseSquadsVaultCheckResponse({ error: 'Address not found' })).toEqual({ error: 'Address not found' });
    });

    it('should parse a body with both an error and isSquad as an error', () => {
        expect(parseSquadsVaultCheckResponse({ error: 'Rate limited', isSquad: false })).toEqual({
            error: 'Rate limited',
        });
    });

    it.each([
        ['null', null, []],
        ['a string', 'Internal Server Error', []],
        ['a body with a null error only', { error: null }, ['isSquad']],
        ['a body without isSquad', { multisig: MULTISIG, version: 'v4' }, ['isSquad']],
        ['isSquad as a string', { isSquad: 'true', multisig: MULTISIG, version: 'v4' }, ['isSquad']],
        ['an unknown version', { isSquad: true, multisig: MULTISIG, version: 'v5' }, ['version']],
        ['a vault without a multisig', { isSquad: true, version: 'v4' }, ['multisig']],
        [
            'a multisig that is not an address',
            { isSquad: true, multisig: 'not-an-address', version: 'v4' },
            ['multisig'],
        ],
    ])('should return a validation error at the failed field for %s', (_, body, path) => {
        expect(parseSquadsVaultCheckResponse(body)).toEqual({ validationError: expect.objectContaining({ path }) });
    });
});
