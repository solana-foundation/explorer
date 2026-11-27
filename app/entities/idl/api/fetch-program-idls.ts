import { Logger } from '@/app/shared/lib/logger';
import { type Cluster } from '@/app/utils/cluster';

import { type SupportedIdl } from '../lib/types';
import { type ProgramIdlPair } from './types';

/**
 * Fetch a program's resolved IDLs from the shared, CDN-cached `/api/idl-latest` route — the single
 * known-cluster IDL source for the IDL card, the program-name label, and the transaction inspector.
 * Every consumer hits the same cache entry.
 *
 * Throws on a non-ok response instead of returning empties: under `useSWRImmutable` a returned value
 * is cached as a success and never revalidated, so a transient 502 would stick as "no IDLs" for the
 * session. Throwing lets SWR treat it as an error and retry (see callers' `errorRetryCount`).
 */
export async function fetchProgramIdls(programId: string, cluster: Cluster): Promise<ProgramIdlPair> {
    try {
        const response = await fetch(`/api/idl-latest?programAddress=${programId}&cluster=${cluster}`);
        if (!response.ok) {
            throw new Error(`/api/idl-latest returned ${response.status}`);
        }
        const { idls } = await response.json();
        // The route omits absent IDLs from the payload entirely (never null), so plain optional access
        // already yields `undefined` for missing sources.
        const pair = {
            anchorIdl: idls?.anchor as SupportedIdl | undefined,
            anchorIdlAddress: idls?.anchorAddress as string | undefined,
            programMetadataIdl: idls?.programMetadata as SupportedIdl | undefined,
            programMetadataIdlAddress: idls?.programMetadataAddress as string | undefined,
        };
        // Normalize once at the fetch boundary so the SWR cache stores the Codama-converted pair.
        // `convertToCodama`'s nodes-from-anchor weight loads via this dynamic import() only when a
        // program IDL is actually fetched, keeping it out of the First Load JS on /address and /tx.
        const { normalizeProgramIdlPair } = await import('../model/normalize-program-idls');
        return normalizeProgramIdlPair(pair, programId);
    } catch (error) {
        Logger.warn('[idl] Failed to fetch program IDLs', {
            cluster,
            error: error instanceof Error ? error.message : String(error),
            programId,
        });
        throw error;
    }
}
