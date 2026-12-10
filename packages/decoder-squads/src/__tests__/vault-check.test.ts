import { is } from 'superstruct';
import { describe, expect, it } from 'vitest';

import { SquadsVaultCheckResponse } from '../vault-check';

const MULTISIG = 'Msig111111111111111111111111111111111111111';

describe('SquadsVaultCheckResponse', () => {
    it.each([
        ['a v3 vault', { isSquad: true, multisig: MULTISIG, version: 'v3' }],
        ['a v4 vault', { isSquad: true, multisig: MULTISIG, version: 'v4' }],
        ['an address that is not a vault', { isSquad: false }],
        ['a failed vault check', { isSquad: null }],
    ])('should accept %s', (_, body) => {
        expect(is(body, SquadsVaultCheckResponse)).toBe(true);
    });

    it.each([
        ['null', null],
        ['a string', 'Internal Server Error'],
        ['a body without isSquad', { multisig: MULTISIG, version: 'v4' }],
        ['isSquad as a string', { isSquad: 'true', multisig: MULTISIG, version: 'v4' }],
        ['an unknown version', { isSquad: true, multisig: MULTISIG, version: 'v5' }],
        ['a vault without a multisig', { isSquad: true, version: 'v4' }],
        ['a multisig that is not an address', { isSquad: true, multisig: 'not-an-address', version: 'v4' }],
    ])('should reject %s', (_, body) => {
        expect(is(body, SquadsVaultCheckResponse)).toBe(false);
    });
});
