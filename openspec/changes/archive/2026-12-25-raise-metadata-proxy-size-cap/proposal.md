# Proposal: Raise the metadata proxy size cap to 10 MB

## Context

- `MAX_SIZE` caps every body the metadata proxy reads. An image above the cap renders the `ProxiedImage` fallback.
- `add-metadata-proxy` set the default to 4 MB and rejected 10 MB because Vercel limits a response body to 4.5 MB.
- The [Vercel Functions limitations](https://vercel.com/docs/functions/limitations) page says: "The response body size limit is 4.5 MB, except for streamed responses." Vercel's Next.js builder deploys every route handler that is not prerendered as a streaming function ([`server-build.ts` at `84878e5`](https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/next/src/server-build.ts#L1134-L1140)). The proxy route is `force-dynamic`, so Vercel does not prerender it.
- Sentry issue `SOLANA-EXPLORER-2N` ("Resource exceeds max size (Content-Length)") recorded 5,048 events from 2026-09-02 to 2026-11-30, about 57 a day. Mad Lads portraits are 5.0 MB to 7.1 MB in a sample of 14 images.

## Why

The 4.5 MB limit does not apply to the proxy route, so the cap can rise with no change to how the proxy reads or sends a body. A 10 MB cap covers the largest sampled image and still bounds the bytes one request buffers.

Alternatives considered:

- **Stream image bodies through a byte counter.** Rejected: the proxy would send `200` before it reads the body, so a body that fails after the headers reaches the browser as a cut-off `200`, not the `502` or `504` that `preserve-upstream-error-status` requires.
- **Redirect an oversize image to its upstream.** Rejected: the browser then fetches the upstream directly, which exposes the viewer's IP and skips the response sandbox.
- **Give the token-info read its own smaller cap.** Rejected: it changes `fetch-token-metaplex.ts`, which this change does not otherwise touch. With one cap, a mint whose `uri` names an image downloads up to 10 MB before the read drops it.

## What Changes

- The `MAX_SIZE` default is 10,000,000 bytes instead of 4,000,000. `NEXT_PUBLIC_METADATA_MAX_CONTENT_SIZE` still overrides it.
- The `metadata-proxy` size cap requirement states the new default and its reason.

## Impact

- One request buffers up to 10 MB.
- Egress grows by about 0.3 GB a day, if every `SOLANA-EXPLORER-2N` event is a 6 MB image.
- `NEXT_PUBLIC_METADATA_MAX_CONTENT_SIZE=4000000` restores the 4 MB cap after a redeploy, because Next.js inlines `NEXT_PUBLIC_*` values at build time.
- Supersedes the 4 MB default and its reason in `add-metadata-proxy`.
- No deployment has served a body above 4.5 MB through the proxy route. A request for Mad Lads #5591 (5,404,959 bytes) through the PR preview settles it: `200` with every byte confirms the claim, and a `500` or a shorter body refutes it.
