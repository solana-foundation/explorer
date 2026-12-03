# Proposal: Proxy the Squads vault check through an API route

## Context

- The Program Multisig tab and badge need to know whether a program's upgrade authority is a Squads vault, and which multisig owns it. A vault address is derived from its multisig address, so the multisig cannot be computed from the vault. Explorer asks the Squads vault check API instead.
- `useSquadsMultisigLookup` in `app/providers/squadsMultisig.tsx` calls that API from the browser. `packages/entity-inspector` calls it from the server with its own copy of the URL.
- The [Vault Check](https://docs.squads.so/main/development/api/vault-check) page asks callers not to expose the endpoint on the frontend, to use SSR or a proxy, and to cache responses. It sets a rate limit of 25 requests per second.
- The page documents `/isSquad/<ADDRESS>`, which returns `isSquad` and `version`. Explorer calls `/isSquadV2/<ADDRESS>`, which also returns `multisig`. Squads does not document `/isSquadV2`.
- Measured on 2026-11-30: the API answers a v3 vault with `200` in about 3s. It answers every v4 vault tested with `502` after about 17s: the upgrade authorities of Drift, Kamino Lending, Orca Whirlpool, Raydium CLMM, Jupiter Perps and SPL Account Compression. Before this change, the browser aborted at 5s, so these programs showed no Program Multisig tab.
- Measured on 2026-12-01: the API also answers addresses that are not vaults with `502` after about 17s: the System Program and two wallets, on `/isSquad` and `/isSquadV2`. No `isSquad: false` reply was seen.
- The Grafana alert `explorer: 5xx responses` fires when Explorer answers more than 20 requests with a 5xx status in 5 minutes.

## Why

A server route follows the Squads requirements: the browser never sees the URL, and the CDN caches each answer. A failed vault check answers `200 { isSquad: null }`. Explorer cannot fix the Squads API, so its failures should not trigger the 5xx alert. Only JSON that fails validation reaches Sentry, because it means Squads changed its response.

Alternatives considered:

- **Answer `502` or `504` for a failed vault check, and exclude the route from the 5xx alert.** Rejected: the exclusion also hides the route's own `500`. The CDN does not cache a 5xx, so every visit to a v4 program page reaches the Squads API.
- **Keep the browser call.** Rejected: it breaks the Squads requirements, and no answer is cached beyond one browser.
- **Share only the URL through `@explorer/entity-inspector/constants`.** Rejected: program ids, account detection and the vault check code would stay split between the app and `entity-inspector`. Per-program code lives in `@explorer/decoder-*` packages.
- **Find the multisig on chain from the authority's transactions.** Deferred: it costs several RPC calls per page and needs its own design.
- **Read a `200` body with an `error` field as "not a vault", as both callers did before this change.** Rejected: Squads does not document that body. If it means a temporary failure, a real vault loses its tab for hours and the MCP tool reports a wrong `not_multisig`. The DAS lookups in `app/entities/digital-asset/api.ts` and `packages/entity-inspector/src/rpc/rpc.ts` also treat an unknown error in a `200` body as a failure.

The trade-off: a dashboard that counts status codes does not see Squads API failures. The `Logger.warn` lines in Grafana still show them.

## What Changes

- Adds `@explorer/decoder-squads` with `./program-ids`, `./detection`, `./vault-check` and `./vault-check-endpoint`. `./vault-check-endpoint` holds the URL and `fetchSquadsVaultCheck`. In `app/**`, an ESLint rule lets only the route import it. `detectSquadsAccountType` takes an `Address`.
- Adds the entity `app/entities/squads-multisig`. It takes the hooks from `app/providers/squadsMultisig.tsx` and `useSquadsMultisigAddresses`.
- Adds `GET /api/squads-vault-check/[address]`. The `squads-vault-check` spec sets its answers, cache times and logs.
- `useSquadsMultisigLookup` calls the route. It still makes no request on clusters other than mainnet.
- `entity-inspector` takes `fetchSquadsVaultCheck` from `@explorer/decoder-squads`, the same fetch the route uses.
- A `200` body with an `error` field counts as a failed vault check. The route caches it for 1 hour, and logs the error as a warning.
- Deletes `app/providers/squadsMultisig.tsx`.

## Impact

- v4 programs show no Program Multisig tab until Squads fixes `/isSquadV2` or Explorer finds the multisig on chain.
- While the API answers `502` for every address it does not confirm as a v3 vault, the Program Multisig tab and badge wait 5s on a mainnet program page, but only when the answer is not cached yet. The route caches the failure for 1 hour, and logs one warning per address each time it asks Squads again.
- Squads API failures appear in Grafana as warnings and do not trigger the 5xx alert. Only JSON that fails validation reaches Sentry, with the failed field and the raw body.
- For a `200` body with an `error` field or JSON that is not a vault check response, the MCP tool reports `unknown` instead of `not_multisig`. It also reports `unknown` when the upgrade authority is not an address, and makes no request.
- The browser waits up to 10s for the route. Before this change it waited up to 5s for the Squads API.
- `ProgramMultisigCard` and `SquadsAccountSection` stay in `app/components/account/`. `detectSquadsAccountType` and `SquadsAccountType` move from `SquadsAccountSection` to `@explorer/decoder-squads/detection`.
- If the multisig account does not match its schema, `ProgramMultisigCard` shows "Unavailable" as the approval threshold.
- If the vault check finds no vault or fails, `ProgramMultisigCard` shows "Squads multisig information is not available for this upgrade authority" and no multisig rows.
