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
    if (!('isSquad' in body)) return undefined;
    if (body.isSquad === false) return { isSquad: false };
    if (body.isSquad !== true || !('version' in body) || !('multisig' in body)) return undefined;
    const { multisig, version } = body;
    if (version !== 'v3' && version !== 'v4') return undefined;
    if (typeof multisig !== 'string' || !isAddress(multisig)) return undefined;
    return { isSquad: true, multisig, version };
}
