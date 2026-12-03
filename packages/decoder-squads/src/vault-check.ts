import { type Address, isAddress } from '@solana/kit';
import { define, enums, type Infer, is, literal, type StructError, type, validate } from 'superstruct';

const SquadsAddress = define<Address>('Address', value => typeof value === 'string' && isAddress(value));

const SquadsVaultResponse = type({
    isSquad: literal(true),
    multisig: SquadsAddress,
    version: enums(['v3', 'v4'] as const),
});

const NotSquadsVaultResponse = type({ isSquad: literal(false) });

// Only a non-null `error` counts, so `{ isSquad: true, error: null }` stays a vault.
const SquadsErrorResponse = type({
    error: define<unknown>('NonNullish', value => value !== null && value !== undefined),
});

export type SquadsVault = Infer<typeof SquadsVaultResponse>;

export type SquadsVersion = SquadsVault['version'];

export type SquadsVaultCheckResponse = SquadsVault | { isSquad: false };

export type SquadsVaultCheckErrorResponse = { error: unknown };

export type SquadsVaultCheckValidationError = { validationError: StructError };

export function parseSquadsVaultCheckResponse(
    body: unknown,
): SquadsVaultCheckResponse | SquadsVaultCheckErrorResponse | SquadsVaultCheckValidationError {
    if (is(body, SquadsErrorResponse)) return { error: body.error };
    if (is(body, NotSquadsVaultResponse)) return { isSquad: false };
    // The vault shape alone, not a union, so the error names the field that failed.
    const [validationError, vault] = validate(body, SquadsVaultResponse);
    if (validationError) return { validationError };

    return { isSquad: true, multisig: vault.multisig, version: vault.version };
}
