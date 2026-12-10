# Proposal: Proxy the Squads vault check through an API route

## Context

- The Program Multisig tab and badge need to know whether a program's upgrade authority is a Squads vault, and which multisig owns it. A vault address is derived from its multisig address, so the multisig cannot be computed from the vault. Explorer asks the Squads vault check API instead.
- `useSquadsMultisigLookup` in `app/providers/squadsMultisig.tsx` calls that API from the browser. `packages/entity-inspector` calls it from the server with its own copy of the URL.
- Explorer called `/isSquadV2/<ADDRESS>` on an AWS Lambda URL. The [Vault Check](https://docs.squads.so/main/development/api/vault-check) page documents only `/isSquad/<ADDRESS>`. It asks callers not to expose the endpoint on the frontend, to use SSR or a proxy, and to cache responses. It sets a rate limit of 25 requests per second.
- Measured on 2026-11-30 and 2026-12-01: that API answered a v3 vault with `200` in about 3s. It answered every v4 vault tested, the System Program and two wallets with `502` after about 17s.
- Measured on 2026-12-03 and 2026-12-07: `/isSquad` and `/isSquadV2` answer `403` with `x-amzn-ErrorType: AccessDeniedException`, also for the v3 vault `CvQZZ23qYDWF2RUpxYJ8y9K4skmuvYEEjH7fK58jtipQ`, the upgrade authority of the Jupiter program `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4`.
- The Squads team answered that the API moved to the Squads multisig API, `GET https://partner.multisig-api.squads.xyz/multisig/<ADDRESS>`. It takes a vault or a multisig address, finds v3 and v4 multisigs, and names the version in `metadata.version`. As of 2026-12-07, Squads publishes no docs for this endpoint.
- Measured on 2026-12-07. `packages/decoder-squads/src/__tests__/vault-check-fixtures.ts` keeps the v3 vault, v4 vault and `Vault not found` bodies:
    - A v3 or v4 vault, also a v4 vault with index 1 or 2, answers `200` with the multisig in `address` and the version in `metadata.version`. The other fields differ between v3 and v4.
    - A multisig address answers `200` with the same body as its vault.
    - The v3 authority with index 2 of the Jupiter multisig, `AQwSXdPDuwVUtRoZzaCh8M4M2F19UCaiztwqitoPWbNx`, answers `400` with `Vault not found`. The authority with index 1 resolves. This is the only v3 authority measured beyond index 1, so it is unverified whether the API finds every v3 authority.
    - An address that is neither, such as the System Program, answers `400` with `{"status":400,"message":"Bad request: Vault not found"}`.
    - A string that is not an address answers `400` with `{"status":400,"message":"Bad request: Invalid address"}`.
    - Each answer took 0.9 to 1.9 seconds. The API asks for no key and sends no `Cache-Control`.
- The Grafana alert `explorer: 5xx responses` fires when Explorer answers more than 20 requests with a 5xx status in the trailing 5 minutes, and the count stays above 20 for 5 minutes.

## Why

A server route keeps the rules of the Vault Check page: the browser never sees the URL, and the CDN caches each answer. Squads has stated no such rules for the Squads multisig API, and that API answers with `access-control-allow-origin: *`, so the rules are unverified for it. The CDN cache still lets many visits share one Squads API request. A failed vault check answers `200 { isSquad: null }`. Explorer cannot fix the Squads API, so its failures should not trigger the 5xx alert. In the route, only JSON that fails validation reaches Sentry, because it means Squads changed its response.

The route maps the Squads answer to its own body `{ isSquad, multisig, version }`, so the browser and the MCP tool do not depend on the Squads shape. Squads publishes no docs, so the structs in `multisig-endpoint.ts` follow the measured bodies. They validate only `address` and `metadata.version`, the only fields that the v3 and v4 bodies share and that Explorer reads. The card and the MCP tool read the threshold and the members from chain.

A `400` answer counts as "not a vault", whatever its message. Squads also answers `400` for a string that is not an address, but `fetchSquadsVaultCheck` takes a valid `Address`, and the route answers its own `400` for an invalid address before it calls Squads.

Alternatives considered:

- **Answer `502` or `504` for a failed vault check, and exclude the route from the 5xx alert.** Rejected: the exclusion also hides the route's own `500`. The CDN does not cache a 5xx, so every visit to a program page with a failed vault check reaches the Squads API.
- **Keep the browser call.** Rejected: no answer is cached beyond one browser, and it breaks the rules of the Vault Check page, which may still apply to the Squads multisig API.
- **Share only the URL through `@explorer/entity-inspector/constants`.** Rejected: program ids, account detection and the vault check code would stay split between the app and `entity-inspector`. Per-program code lives in `@explorer/decoder-*` packages.
- **Find the multisig on chain from the authority's transactions.** Deferred: it costs several RPC calls per page and needs its own design.
- **Read a `400` as "not a vault" only with the message `Bad request: Vault not found`.** Rejected: the message is free text that Squads does not document. If Squads rewords it, every address that is not a vault becomes a failed vault check.
- **Read a multisig address as a vault, as Squads does.** Rejected: a multisig account is not a vault. The tab would name a multisig for an upgrade authority that is not one of its vaults.
- **Read the threshold and the members from the Squads answer, and drop the on-chain decode.** Deferred: the data would come from the Squads API instead of the chain, which needs its own decision.

The trade-off: a dashboard that counts status codes does not see Squads API failures. Only the `Logger.warn` lines show them, and only when `NEXT_LOG_LEVEL` is 2 or higher.

## What Changes

- Adds `@explorer/decoder-squads` with `./program-ids`, `./detection`, `./vault-check` and `./multisig-endpoint`. `./multisig-endpoint` holds the URL and `fetchSquadsVaultCheck`. In `app/**`, an ESLint rule blocks its import outside the route. The rule shares its `ignores` with the `@sentry/nextjs` and Jest bans, so `app/shared/lib/logger.ts` and `app/shared/lib/sentry/**` may also import it, and the route may import `@sentry/nextjs` and Jest. `detectSquadsAccountType` takes an `Address`.
- `fetchSquadsVaultCheck` calls `partner.multisig-api.squads.xyz/multisig/<ADDRESS>` and returns a vault, "not a vault" or a failed vault check. The route maps the result to `{ isSquad, multisig, version }`. `./vault-check` holds `SquadsVaultCheckResponse`, the struct of the route body, and the browser validates the route body with it.
- A `400` answer and a multisig address both count as "not a vault". Any other non-OK answer counts as a failed vault check.
- Adds the entity `app/entities/squads-multisig`. It takes the hooks from `app/providers/squadsMultisig.tsx` and `useSquadsMultisigAddresses`.
- Adds `GET /api/squads-vault-check/[address]`. The `squads-vault-check` spec sets its answers, cache times and logs.
- `useSquadsMultisigLookup` calls the route. It still makes no request on clusters other than mainnet.
- `entity-inspector` takes `fetchSquadsVaultCheck` from `@explorer/decoder-squads`, the same fetch the route uses.
- The card and the MCP tool decode the multisig account only when the Squads program of its version owns it, because the Anchor coder and the IDL decoder check only the discriminator.
- Deletes `app/providers/squadsMultisig.tsx`.

## Impact

- Programs with a v4 vault as upgrade authority, or a v3 vault that the API finds, show the Program Multisig tab. A v3 vault that the API does not find answers `{ isSquad: false }` and is cached for 4 hours, and the MCP tool reports it as `not_multisig`.
- Explorer depends on an undocumented endpoint and reads every `400` as "not a vault". If Squads answers `400` for another reason, the route caches "not a vault" for 4 hours and logs nothing.
- Explorer trusts the multisig address that the Squads API answers, and does not derive the vault address to confirm it.
- The route accepts any valid address, and each address that the CDN has not cached costs one Squads API request. The rate limit of the Squads multisig API is unknown. If Squads throttles Explorer, vault checks fail and the route caches the failure for 1 hour.
- Squads API failures do not trigger the 5xx alert. The route logs them with `Logger.warn`, which writes a line only when `NEXT_LOG_LEVEL` is 2 or higher. The repo does not show the production value. In the route, only JSON that fails validation reaches Sentry, with the failed field and the raw body.
- For JSON that fails validation, the MCP tool reports `unknown` instead of `not_multisig`. A non-OK answer other than `400` still gives `unknown`. It also reports `unknown` when the upgrade authority is not an address, and makes no request.
- The browser waits up to 10s for the route. Before this change it waited up to 5s for the Squads API.
- `ProgramMultisigCard` and `SquadsAccountSection` stay in `app/components/account/`. `detectSquadsAccountType` and `SquadsAccountType` move from `SquadsAccountSection` to `@explorer/decoder-squads/detection`.
- If the multisig account does not match its schema, `ProgramMultisigCard` shows "Unavailable" as the approval threshold, and the browser reports the mismatch to Sentry. It also shows "Unavailable" when the account fetch fails, for example when another program owns the account, and when no Squads IDL loads.
- If the route answers a body that fails `SquadsVaultCheckResponse`, the browser reports it to Sentry and shows no multisig. A non-OK status, a body that is not JSON, a timeout or a network error also shows no multisig, but calls only `Logger.warn`, which prints nothing in the browser.
- A browser report reaches Sentry only when `NEXT_PUBLIC_SENTRY_CLIENT_ERRORS` is `true`, and then at the client error sample rate in `sentry/lib/config.mjs`.
- If the vault check finds no vault or fails, `ProgramMultisigCard` shows "Squads multisig information is not available for this upgrade authority" and no multisig rows.
