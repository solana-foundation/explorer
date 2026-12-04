## MODIFIED Requirements

### Requirement: Transaction details SHALL be fetched with kit at transaction version 1

The transaction detail page SHALL request `getTransaction` through `@solana/kit` with `maxSupportedTransactionVersion: 1`, and SHALL NOT use web3.js `Connection` for that fetch. web3.js validates the response version against a `'legacy' | 0` superstruct union, so it throws on a v1 response rather than rendering it, and its `VersionedMessage` cannot represent a v1 message at all.

The kit response SHALL be adapted into the web3.js-shaped `ParsedTransactionWithMeta` the page's components already consume, with two exceptions. The version SHALL be widened to `'legacy' | 0 | 1`. Each token balance SHALL be a `TransactionTokenBalance`, whose `tokenAmount` holds the raw amount as a `bigint`, in place of `uiTokenAmount`. Numeric fields the RPC serves as `bigint` (slot, block time, fee, balances, compute units consumed) SHALL be narrowed to `number`, and `costUnits` SHALL be preserved even though kit does not declare it.

#### Scenario: v1 transaction on a cluster that has them

- **WHEN** the detail page loads a transaction whose version is 1
- **THEN** the page SHALL render it fully rather than erroring or reporting it as not found

#### Scenario: Legacy and v0 transactions

- **WHEN** the detail page loads a legacy or v0 transaction
- **THEN** it SHALL render exactly as before, including the fee, transaction cost and compute units
- **AND** each token balance row SHALL show its amount with thousands separators and no trailing zeros

#### Scenario: Token balance above 2^53 base units

- **WHEN** a token balance of a mint with no scaled UI amount multiplier holds more than 2^53 base units
- **THEN** its row SHALL show every digit of the amount

#### Scenario: Cluster that predates v1

- **WHEN** the RPC node holds no v1 transactions
- **THEN** requesting a ceiling of 1 SHALL be inert, because the node compares that ceiling only against the versions it actually holds
