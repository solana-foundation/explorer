import 'server-only';

import { type ProgramIdlNames, resolveProgramIdlNames } from '@entities/idl/server';
import { lookupTokenInfos } from '@entities/token-info/server';
import { parseSymbol } from '@entities/untrusted-text/server';
import { toLoggedError } from '@explorer/utils';
import { isAddress } from '@solana/kit';
import { type ServerCluster, serverClusterUrl } from '@utils/cluster';

import { isRetryableError } from '@/app/shared/lib/errors';

import { ERROR_NAME_TIMEOUT_MS } from '../config';
import { reportFailure } from '../lib/report-failure';

type LookupContext = { cluster: ServerCluster; signature: string };

export async function lookupSymbols(
    { cluster, signature }: LookupContext,
    mints: string[],
): Promise<{ symbols: Map<string, string>; isUnavailable: boolean }> {
    const addresses = mints.filter(mint => isAddress(mint));
    if (addresses.length === 0) return { isUnavailable: false, symbols: new Map() };
    try {
        const lookup = await lookupTokenInfos({ addresses, cluster, genesisHash: undefined });
        // `lookupTokenInfos` reports a failure that it returns, so only a thrown one is reported here.
        if (lookup.kind !== 'resolved') return { isUnavailable: true, symbols: new Map() };
        // The creator of an unverified token chooses its symbol, so it can copy the symbol of another token.
        const verified = lookup.tokens.filter(token => token.verified);
        return {
            isUnavailable: false,
            symbols: new Map(
                verified.flatMap(({ address, symbol: rawSymbol = '' }) => {
                    const symbol = parseSymbol(rawSymbol);
                    return symbol === undefined ? [] : [[address, symbol] as const];
                }),
            ),
        };
    } catch (error) {
        reportFailure('token-lookup', { error: toLoggedError(error), signature });
        return { isUnavailable: true, symbols: new Map() };
    }
}

export async function lookupErrorName(
    { cluster, signature }: LookupContext,
    { code, programAddress }: { code: number; programAddress: string },
): Promise<{ kind: 'resolved'; name: string | undefined } | { kind: 'unreadable' } | { kind: 'unavailable' }> {
    const abortSignal = AbortSignal.timeout(ERROR_NAME_TIMEOUT_MS);
    let hasFetchFailed = false;
    let names: ProgramIdlNames | undefined;
    try {
        names = await resolveProgramIdlNames(serverClusterUrl(cluster), programAddress, {
            abortSignal,
            initialDelay: 200,
            maxRetries: 1,
            // Called for a failed fetch only, so it tells an outage from an IDL that the name builder cannot read.
            shouldRetry: error => {
                hasFetchFailed = true;
                return isRetryableError(error);
            },
        });
    } catch (error) {
        const isUnavailable = hasFetchFailed || abortSignal.aborted;
        reportFailure(isUnavailable ? 'idl-unavailable' : 'idl-build', {
            error: toLoggedError(error),
            programAddress,
            signature,
        });
        return { kind: isUnavailable ? 'unavailable' : 'unreadable' };
    }
    return { kind: 'resolved', name: names?.resolveErrorName?.(code) };
}
