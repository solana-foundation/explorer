import { type Address, isAddress } from '@solana/kit';
import { define, enums, type Infer, literal, type, union } from 'superstruct';

export const SquadsAddress = define<Address>('Address', value => typeof value === 'string' && isAddress(value));

export const SquadsVersion = enums(['v3', 'v4'] as const);

export type SquadsVersion = Infer<typeof SquadsVersion>;

const SquadsVault = type({
    isSquad: literal(true),
    multisig: SquadsAddress,
    version: SquadsVersion,
});

export type SquadsVault = Infer<typeof SquadsVault>;

/** Body of `GET /api/squads-vault-check/[address]`. `isSquad: null` marks a failed vault check. */
export const SquadsVaultCheckResponse = union([
    SquadsVault,
    type({ isSquad: literal(false) }),
    // eslint-disable-next-line unicorn/no-null -- JSON drops `undefined`, and `false` means "not a vault"
    type({ isSquad: literal(null) }),
]);

export type SquadsVaultCheckResponse = Infer<typeof SquadsVaultCheckResponse>;
