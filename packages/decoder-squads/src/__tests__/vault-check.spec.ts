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

    it('should parse an address that is not a vault', () => {
        expect(parseSquadsVaultCheckResponse({ isSquad: false, version: '' })).toEqual({ isSquad: false });
    });

    it('should parse an error body', () => {
        expect(parseSquadsVaultCheckResponse({ error: 'Address not found' })).toEqual({ error: 'Address not found' });
    });

    it.each([
        ['null', null],
        ['a string', 'Internal Server Error'],
        ['a body without isSquad', { multisig: MULTISIG, version: 'v4' }],
        ['an unknown version', { isSquad: true, multisig: MULTISIG, version: 'v5' }],
        ['a vault without a multisig', { isSquad: true, version: 'v4' }],
        ['a multisig that is not an address', { isSquad: true, multisig: 'not-an-address', version: 'v4' }],
    ])('should return undefined for %s', (_, body) => {
        expect(parseSquadsVaultCheckResponse(body)).toBeUndefined();
    });
});
