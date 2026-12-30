## RENAMED Requirements

- FROM: `### Requirement: The cluster entity owns rpc client construction`
- TO: `### Requirement: The shared rpc module owns rpc client construction`
- FROM: `### Requirement: Clients are memoized per URL`
- TO: `### Requirement: Clients are memoized per target`

## MODIFIED Requirements

### Requirement: The shared rpc module owns rpc client construction

App code that needs a kit rpc client SHALL obtain it from `app/shared/lib/rpc`, through `useSolanaRpc()` or `getRpc(target)`, rather than calling `createSolanaRpc` directly. A target is a URL or an `RpcTarget`. A URL SHALL get the default provider, and so SHALL `useSolanaRpc()`. A caller of a method that a provider lists SHALL pass the target of its cluster. The module SHALL NOT import an entity. The cluster entity SHALL describe targets, and MAY re-export the module.

#### Scenario: A React component needs the active cluster's rpc

- **WHEN** a component inside `ClusterProvider` needs an rpc client for the active cluster
- **THEN** it obtains one from `useSolanaRpc()`
- **AND** the client sends every request unchanged, whatever the switch of the cluster is

#### Scenario: Non-React code needs an rpc for a known URL

- **WHEN** code outside the React tree holds a cluster URL and needs an rpc client
- **THEN** it obtains one from `getRpc(url)`

#### Scenario: A URL names no provider

- **WHEN** code passes a URL to `getRpc`
- **THEN** the client sends every request unchanged

#### Scenario: App code creates its own client

- **WHEN** an app source file outside `app/shared/lib/rpc` creates an rpc client from `@solana/kit`
- **THEN** the unit tests fail

#### Scenario: Code holds the target of a cluster

- **WHEN** code holds an `RpcTarget` and needs an rpc client
- **THEN** it obtains one from `getRpc(target)` that sends requests to the URL of the target

### Requirement: Clients are memoized per target

`getRpc` MUST return the same client instance for repeated calls with an equal target, and distinct instances for distinct targets. Two `RpcTarget` values are equal when all their fields are equal. The returned identity MUST be stable enough to appear in a React hook dependency array without re-firing effects across renders for an unchanged target. The cache MUST be bounded, evicting the oldest entry once the bound is exceeded, so free-form custom endpoint URLs cannot grow it for the life of the tab; the bound MUST be generous enough that eviction never touches a target in active use. Looking up an already-cached target MUST NOT mutate the cache, so the accessor is safe to call during a React render.

#### Scenario: Repeated calls with one URL

- **WHEN** `getRpc` is called twice with the same URL
- **THEN** both calls return the same client instance

#### Scenario: Repeated calls with equal targets

- **WHEN** `getRpc` is called with two separate `RpcTarget` objects whose fields are equal
- **THEN** both calls return the same client instance

#### Scenario: Two different endpoints

- **WHEN** `getRpc` is called with two different URLs
- **THEN** it returns two distinct client instances

#### Scenario: Two providers behind one URL

- **WHEN** `getRpc` is called with two targets that share a URL and name different providers
- **THEN** it returns two distinct client instances

#### Scenario: A flood of one-off custom URLs

- **WHEN** more distinct URLs than the cache bound are requested
- **THEN** the oldest clients are evicted
- **AND** clients cached within the bound keep their identity

## ADDED Requirements

### Requirement: The rpc provider is selected per cluster

A provider decides how each RPC method is requested and how its answer is read. Every client SHALL have a provider, and every target SHALL name one of the known providers. The default provider SHALL send every request unchanged. The adapting provider SHALL apply the rules of "Token accounts have a second source", "Token accounts are requested with an accepted commitment", and "An RPC method can be optional". Mainnet, testnet, devnet, and Custom SHALL each have their own switch, and every switch SHALL be off by default. A switch that is on SHALL select the adapting provider for its own cluster only. Every other cluster SHALL use the default provider.

#### Scenario: One switch is on

- **WHEN** the switch of one cluster is on and the other switches are off
- **THEN** only the target of that cluster names the adapting provider

#### Scenario: Every switch is off

- **WHEN** no switch is on
- **THEN** the target of every cluster names the default provider

#### Scenario: A target names an unknown provider

- **WHEN** code creates a target with a name that is not a known provider
- **THEN** the type check fails

### Requirement: A switch changes the provider and nothing else

A switch SHALL NOT change the URL of a cluster. Only the cluster entity SHALL read a switch, and it SHALL read all of them in one file. The entity SHALL NOT expose a switch. Pages, hooks, API routes, and the shared rpc module SHALL receive a target.

#### Scenario: A switch is turned on

- **WHEN** the switch of a cluster is turned on
- **THEN** the browser and server URLs of the cluster stay the same

#### Scenario: Another app file reads a switch

- **WHEN** an app source file outside the owner of the switches names a switch
- **THEN** the unit tests fail

### Requirement: A provider overrides only the methods it lists

A provider SHALL list each RPC method that it handles differently. A method that the provider does not list SHALL be sent unchanged. A client SHALL have the same TypeScript type for every provider.

#### Scenario: A method that is not listed is requested

- **WHEN** a caller requests a method that the provider does not list
- **THEN** the endpoint receives the request of the caller unchanged

#### Scenario: The client type loses an overload

- **WHEN** the client type no longer infers a result from the requested encoding
- **THEN** the type check fails

### Requirement: Token accounts have a second source

The adapting provider SHALL read the token accounts of a wallet from the token index of the endpoint when the endpoint refuses the direct request. A rate limit SHALL count as a refusal. The rule SHALL NOT depend on the cluster. The answer SHALL have the shape of the direct answer. The caller SHALL get the original failure when the index cannot give a complete list.

#### Scenario: The endpoint does not serve the direct request

- **WHEN** the endpoint refuses the direct request and serves the token index
- **THEN** the caller gets the open token accounts of the requested token program

#### Scenario: The endpoint limits the rate of the direct request

- **WHEN** the endpoint answers the direct request with a rate limit and serves the token index
- **THEN** the caller gets the open token accounts of the requested token program

#### Scenario: The direct request fails for another reason

- **WHEN** the endpoint answers the direct request with an error that is not a refusal
- **THEN** the caller gets the original failure
- **AND** the token index is not read

#### Scenario: The endpoint has no token index

- **WHEN** the endpoint serves neither the direct request nor the token index
- **THEN** the caller gets the original failure

#### Scenario: The index can hold more accounts than it returned

- **WHEN** the token index returns a full page
- **THEN** the caller gets the original failure instead of a partial list

### Requirement: Token accounts are requested with an accepted commitment

The adapting provider SHALL request token accounts with the `confirmed` commitment when the caller asks for `processed`. It SHALL keep every other part of the request.

#### Scenario: A caller asks for processed token accounts

- **WHEN** a caller asks the adapting provider for token accounts with the `processed` commitment
- **THEN** the endpoint receives the same request with the `confirmed` commitment

#### Scenario: A caller asks the default provider

- **WHEN** a caller asks the default provider for token accounts with the `processed` commitment
- **THEN** the endpoint receives the `processed` commitment

### Requirement: An RPC method can be optional

An endpoint MAY leave out an RPC method, as [Cloudbreak does with its optional modules](https://github.com/solana-rpc/cloudbreak/blob/e4d8bc08f74ac576af782337a0d07f6ef573e674/README.md#optional-modules), for example `getSupply`. A provider SHALL list the methods that it treats as optional. The provider SHALL tell the caller that an optional method is unavailable when the endpoint does not serve it. The caller SHALL hold the absence as a value of its answer, and SHALL NOT report it as a failure. The provider SHALL pass every other failure to the caller unchanged.

#### Scenario: The endpoint does not serve an optional method

- **WHEN** a caller requests an optional method that the endpoint does not serve
- **THEN** the answer of the caller is the value that means unavailable
- **AND** no failure is reported

#### Scenario: An optional method fails for another reason

- **WHEN** the endpoint serves an optional method and the request fails
- **THEN** the caller gets the original failure

#### Scenario: A page needs an unavailable method

- **WHEN** a method that a page needs is unavailable
- **THEN** the page says that the data is unavailable for the cluster
- **AND** the page offers no retry

### Requirement: A Custom cluster never uses the switch of another cluster

A Custom selection SHALL resolve to a target with its own endpoint. Only the switch of Custom SHALL change its provider. The server SHALL NOT resolve an endpoint supplied by a client.

#### Scenario: Custom is selected while the switches of the public clusters are on

- **WHEN** the selection is Custom, its own switch is off, and every other switch is on
- **THEN** the target holds the endpoint of the selection
- **AND** the target names the default provider

#### Scenario: The switch of Custom is on

- **WHEN** the selection is Custom and only its own switch is on
- **THEN** the target holds the endpoint of the selection and names the adapting provider
- **AND** the targets of the public clusters do not change

#### Scenario: The server receives the Custom cluster param

- **WHEN** a request that needs an RPC endpoint names the Custom cluster
- **THEN** the server refuses the request

### Requirement: An error report lists the version that answered each call

Every report to the error tracker SHALL list the RPC calls that the shared rpc module made before it, in order. Each entry SHALL name the method, the `apiVersion` of the answer, the provider, and the endpoint. An entry SHALL say so when the answer carried no version, and SHALL mark a call that failed. An entry SHALL NOT hold the host of an endpoint outside `solana.com`. The version SHALL NOT select a provider.

#### Scenario: Two calls get answers from different software

- **WHEN** one endpoint answers two calls with different versions and an error is reported after them
- **THEN** the report lists each call with its own version

#### Scenario: A call fails

- **WHEN** a call fails and an error is reported after it
- **THEN** the report marks that call as failed and says that no version was provided

#### Scenario: The endpoint can belong to a visitor

- **WHEN** the endpoint is not a host of `solana.com`
- **THEN** the entry contains neither its host nor its URL

### Requirement: The browser reports a failed call that no server sees

A failed token accounts request and a failed stake request SHALL be reported to the error tracker from the browser on every public cluster. These reports SHALL have their own sample rate, higher than the rate of other browser errors. A failure of a Custom endpoint SHALL NOT be reported.

#### Scenario: A public cluster refuses the token accounts of a wallet

- **WHEN** the token accounts request of a page fails on a public cluster
- **THEN** the browser reports the failure with its reason, at the sample rate of failed RPC calls

#### Scenario: A Custom endpoint fails

- **WHEN** the token accounts request of a page fails on a Custom endpoint
- **THEN** the browser reports nothing

### Requirement: A browser report holds no URL of an RPC endpoint

A report or a trace that the browser sends to the error tracker SHALL NOT hold the path or the query of a URL of another host. It SHALL NOT hold `customUrl`. This applies to the requests, the navigations, the page address, the referrer, and the spans.

#### Scenario: An error follows the use of a Custom endpoint

- **WHEN** a visitor uses a Custom endpoint, moves to a public cluster, and an error is reported
- **THEN** no part of the report holds the URL of the Custom endpoint

#### Scenario: An error is reported on a page of a Custom cluster

- **WHEN** the address of the page holds `customUrl`
- **THEN** the report names the page without its query

### Requirement: A server report holds only the origin of an outgoing request

A report or a trace that the server or the edge sends to the error tracker SHALL hold only the origin of the URL of an outgoing request. The path and the query SHALL NOT be sent. The method and the status of the request SHALL stay.

#### Scenario: An error follows a request to an RPC endpoint with a token in its path

- **WHEN** the server asks that endpoint and then reports an error
- **THEN** the report names the origin of the endpoint and the status of the request
- **AND** the token is in no part of the report
