// PMP leg — @solana/idl owns the lookup order (canonical PDA first, then the fndn fallback
// authority) and the metadata decode. URL-hosted content is never fetched.
import { fetchPmpIdl as resolvePmpIdl, type SolanaRpcClient } from '@solana/idl';
import type { Address } from '@solana/kit';

import { type PublishedIdl, toPublishedIdl } from './solana-idl.js';

const PMP_OPTIONS = { followUrlSources: false } as const;

/**
 * Resolve the program's PMP `idl` metadata; `undefined` when none is published. Pass an `authority`
 * to pin a single lookup — by default the canonical PDA is tried first, then the fndn fallback
 * authority.
 *
 * URL-hosted content is not followed: the URL is chosen by the program's owner, and this runs on the
 * Explorer server (the MCP route), so fetching it would let anyone make the server request an address
 * of their choosing. Such an IDL surfaces as `IDL_ERROR__IDL_FETCH_FAILED`.
 *
 * This is the one leg where upstream reports `payload` for a failed *read* as well as for unusable
 * bytes — it catches every non-`SolanaError` throw — so that reason stays retryable here.
 */
export async function fetchPmpIdl(
    rpc: SolanaRpcClient,
    program: Address,
    authority: Address | null | undefined,
): Promise<PublishedIdl | undefined> {
    const options = authority === undefined ? PMP_OPTIONS : { ...PMP_OPTIONS, authority };
    return toPublishedIdl(await resolvePmpIdl(rpc, program, options), { retryablePayload: true });
}
