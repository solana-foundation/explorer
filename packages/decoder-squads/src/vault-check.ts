import { type Address, isAddress } from '@solana/kit';

export type SquadsVersion = 'v3' | 'v4';

export type SquadsVaultCheckResponse =
    { isSquad: true; version: SquadsVersion; multisig: Address } | { isSquad: false };

export type SquadsVaultCheckErrorResponse = { error: unknown };

/** Returns `undefined` for a body that is neither a vault check response nor an error response. */
export function parseSquadsVaultCheckResponse(
    body: unknown,
): SquadsVaultCheckResponse | SquadsVaultCheckErrorResponse | undefined {
    if (typeof body !== 'object' || body === null) return undefined;
    if ('error' in body) return { error: body.error };

    const isSquad = 'isSquad' in body ? body.isSquad : undefined;
    if (isSquad === false) return { isSquad: false };
    if (isSquad === true) return parseVaultResponse(body);
    return undefined;
}

function parseVaultResponse(body: object): Extract<SquadsVaultCheckResponse, { isSquad: true }> | undefined {
    const version = 'version' in body ? body.version : undefined;
    const multisig = 'multisig' in body ? body.multisig : undefined;
    if (!isSquadsVersion(version) || typeof multisig !== 'string' || !isAddress(multisig)) return undefined;
    return { isSquad: true, multisig, version };
}

function isSquadsVersion(value: unknown): value is SquadsVersion {
    return value === 'v3' || value === 'v4';
}
