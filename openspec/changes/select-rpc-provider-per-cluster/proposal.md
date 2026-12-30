# Proposal: Select the RPC provider per cluster

## Context

- Clusters move to a new RPC version at different times, so mainnet, testnet, and devnet can answer the same method differently.
- An endpoint can refuse a method that another endpoint serves, for example the token accounts of a wallet. It can also leave a method out, because [Cloudbreak has optional modules](https://github.com/solana-rpc/cloudbreak/blob/e4d8bc08f74ac576af782337a0d07f6ef573e674/README.md#optional-modules).
- Before this change the app sent every method to every cluster in the same way, and had no place to handle a difference.

## Why

**The idea: a provider decides how each RPC method is handled.** A provider is a named set of rules, with one override per RPC method. An override can combine rules. The client applies the rule to the request and to its answer. A method without a rule is sent unchanged. A provider is not a URL, a cluster, or an RPC vendor: two clusters can use one provider, and changing the provider keeps the URL.

A page asks for data in the same way whatever the endpoint serves, so a difference between endpoints is handled once and not in each page. Each public cluster that changes version has its own switch, because the versions arrive at different times.

Alternatives considered:

- **A check in each caller.** Rejected: every page that asks becomes a condition to delete later.
- **One switch for all clusters.** Rejected: a problem on testnet would also switch mainnet and devnet back.
- **A second pair of URL variables per switch.** Rejected: the existing variables already set the endpoint.
- **Client construction in the cluster entity.** Rejected: the code that creates clients would depend on the code that describes clusters.
- **Wrapping the typed methods.** Rejected: it keeps only one overload of each method, so callers lose the types that `@solana/kit` infers.
- **No provider for a cluster whose switch is off.** Rejected: it needs a second path that creates clients, and a mistyped name would silently select it.
- **Selecting the provider by `apiVersion`.** Rejected: the version comes only with a successful answer. A method that is missing answers without one, and a commitment has to change before the request is sent. The version also does not say which optional modules an endpoint enables.
- **Moving every call to the provider of its cluster in this change.** Rejected: only the affected methods need it, and the other calls would add risk without a benefit.

The trade-offs:

- Public environment variables are inlined at build time, so changing a switch needs a new build.
- A caller cannot see a rule, so the request that is sent can differ from the request that was written. `PROVIDERS` is the one place that lists every rule.

## What Changes

**How it works.** A caller passes an `RpcTarget` (`{ provider, url }`) to `getRpc`. `getRpc` looks up the provider in `PROVIDERS` and wraps the transport of the client with its rules. The rules work on the raw request, below the typed client, so every provider gives the same client type.

**The providers** are listed in `app/shared/lib/rpc/providers.ts`:

- The default provider has no rules.
- The adapting provider (`adapting`) handles the differences between endpoints. Its rules are:
    - **Second source.** Token accounts come from the token index when the endpoint refuses the direct request. A rate limit counts as a refusal, because a browser cannot tell the two apart.
    - **Changed commitment.** A token accounts request for `processed` is sent as `confirmed`, because the newer RPC refuses `processed` by default. The balances can be slightly older than the caller asked for.
    - **Optional method.** A method that the endpoint does not serve is reported as unavailable. The function that asks for the data returns the absence as a value (`MethodUnavailable`), so the page handles it as one of its states, without a retry or an error report.

**Which provider a call gets:**

- The calls that request an affected method pass the target of their cluster.
- Every other call passes a URL, or uses `useSolanaRpc()`, and gets the default provider. Its requests are the same as before.
- `fetchCollectionNfts`, `useWalletDelegations`, and `useWalletPlans` also pass a target. No provider has a rule for their method, `getProgramAccounts`, so their requests are the same as before. A later rule for it needs no change in them.
- No app code creates a `@solana/kit` client outside `app/shared/lib/rpc`. The implementation behind a URL can then change in one place, and a call can move to the provider of its cluster by passing a target instead of a URL.

**Where the choice is made.** `app/entities/cluster/lib/rpc-provider.ts` holds the targets of every cluster and is the only app file that reads a switch. `useCluster()` returns the target in the browser, and `serverClusterTarget` returns it on the server.

**What an error report shows.** Each report to Sentry lists the RPC calls that came before it, in order, as breadcrumbs. Each one names the method, the `apiVersion` of its answer, the provider, and the endpoint. One URL can answer two calls with different software, so the version belongs to the call and not to the endpoint. The version explains why a rule behaved as it did, and never selects one.

## Rollout

1. The switches are enabled and deployed one cluster at a time, mainnet last.
2. A separate change then makes the adapting provider the default behaviour, and deletes the switches and the old logic.

## Impact

- With every switch off, every request has the same URL, method, and parameters as before. Calls to one URL share a client, so two identical requests made in the same microtask are sent once.
- Custom endpoints have their own switch, so a custom URL behaves as before until it is on.
- A failed token accounts or stake request of the browser is reported on every public cluster. These reports have a higher sample rate than other browser errors, because no server sees the request. `CLIENT_ERROR_SAMPLE_RATES` owns both rates.
- The browser no longer sends Sentry the breadcrumbs that the SDK makes for requests to other hosts, or for requests and navigations with `customUrl`. They held the full RPC URL, which can carry a key.
- The page address, the referrer, and the spans of the browser lose `customUrl` for the same reason. The whole query goes with it, because an unencoded `customUrl` spills into the params after it.
- Accepted loss: an RPC call that the browser makes outside the shared rpc module leaves no entry in a report. These are `getTransactionsForAddress`, the DAS calls for digital assets, and the calls of `@solana/web3.js`.
- The server and the edge send Sentry only the origin of each outgoing request, in breadcrumbs and in spans. The SDK filters query values with a known name, but an RPC URL can carry its token in the path. The path of every other upstream request is lost too. A list of secret URLs was rejected, because a URL that is missing from the list would leak.
- Rate limit handling stays as it was. `createRateLimitedQueue` still paces and retries the transaction history above the client, and the client passes a rate limit to its caller. The token accounts rule of the adapting provider is the one exception.
- Every cluster resolves to the same URL as before, whatever the switches are.
- `getRpc` moves from the cluster entity to `app/shared/lib/rpc`. The cluster entity re-exports it.
- Accepted risk: a real rate limit on the token accounts request also reads the token index, which adds requests to an endpoint that is already limiting them.
- Accepted risk: a call that passes a URL ignores the switch of its cluster. A method that gets a rule later needs its callers moved to targets.

## Open question

Which HTTP statuses mean that an endpoint does not serve an optional method. Only the JSON-RPC error counts until the RPC operator confirms them. The token accounts rule already differs: it also accepts HTTP 429 and the code for a program that is not indexed, and it does not accept an internal error with a "method not found" message.
