# transaction-details Specification

## Purpose
The Explorer fetches and decodes transaction details with kit, including v1 transactions.
## Requirements
### Requirement: v1 resource limits SHALL be decoded from the wire bytes and rendered distinctly

v1 carries its compute unit limit, heap size, loaded accounts data size limit and total priority fee in a message-level config rather than in Compute Budget instructions. The RPC's `jsonParsed` encoding does not surface that config, so it SHALL be recovered by decoding the `base64` wire bytes. That decoding SHALL use kit's `getTransactionDecoder` and `getCompiledTransactionMessageDecoder` rather than a decoder maintained in this repository.

The config SHALL be read by `readTransactionConfig` from `@explorer/parsers/transaction`, which decodes it with kit's `decompileTransactionConfig`. The type describing it SHALL be the package's `TransactionConfig`, which repeats kit's `V1TransactionConfig` field for field.

The detail page SHALL read the limits through `getV1ResourceLimits`, which returns the declared value, with the compute unit limit capped at `MAX_COMPUTE_UNITS`, or, for a limit the message does not declare, the minimum value that the `TransactionConfigMask` section of [SIMD-0385](https://github.com/solana-foundation/solana-improvement-documents/blob/1974773ff2279699b534e41934248c40a1413bfa/proposals/0385-transaction-v1.md) assigns. When the raw transaction fetch succeeds, the summary card SHALL render the heap size, loaded accounts data size limit and priority fee rows for every v1 transaction, so an undeclared limit reads as the value the runtime applies.

The priority fee SHALL be labelled as a total amount so it is not read as v0's per-compute-unit price in micro-lamports. The compute unit limit shown for a v1 transaction SHALL come from the config rather than from a scan of Compute Budget instructions, which v1 does not carry.

#### Scenario: v1 transaction that sets resource limits

- **WHEN** a v1 message sets any of the four limits
- **THEN** the summary card SHALL render each limit that is present
- **AND** the priority fee SHALL be presented as a total in lamports, distinct from the per-compute-unit price

#### Scenario: v1 transaction that leaves resource limits undeclared

- **WHEN** a v1 message leaves any of the four limits undeclared
- **THEN** the summary card SHALL render each undeclared limit at its SIMD-0385 minimum: a heap size of `V1_DEFAULT_HEAP_SIZE_BYTES`, a loaded accounts data size limit of `V1_DEFAULT_LOADED_ACCOUNTS_DATA_SIZE_LIMIT_BYTES` and a priority fee of 0
- **AND** an undeclared compute unit limit SHALL show as 0 in the "CUs Consumed / Limit" row, where the transaction reports consumed compute units

#### Scenario: Wire bytes that cannot be decoded

- **WHEN** decoding the config throws
- **THEN** the resource limit rows SHALL be omitted
- **AND** the rest of the detail page SHALL render

### Requirement: Transaction wire bytes SHALL be decoded by kit, except a version kit rejects

The transaction wire envelope SHALL be split into its message and signatures by `decodeWireTransaction` from `@explorer/parsers/transaction`. It SHALL use kit's `getTransactionDecoder` for legacy, v0 and v1. The repository SHALL maintain its own wire-envelope decoder only for v2, because kit rejects the v2 version byte. The repository SHALL NOT depend on `@solana/transaction-introspection` directly, because `@solana/kit` re-exports it.

Message bytes handed to callers SHALL be copied out of the response buffer, so a caller owns the array it is given.

Signatures SHALL be rendered in signer order. A signer slot that has not been signed SHALL carry no signature, so it is not reported as one that fails to verify.

#### Scenario: Fetching a transaction for the inspector

- **WHEN** `fetchRawTransaction` decodes a `base64` response
- **THEN** the message bytes SHALL be exactly those the RPC served, so the download button is byte-exact on every version

#### Scenario: Partially signed transaction

- **WHEN** a message requires more signatures than have been supplied
- **THEN** each unsigned signer position SHALL be reported as carrying no signature

### Requirement: Transaction details SHALL be fetched with kit at the newest transaction version the parser reads

The transaction detail page SHALL request `getTransaction` through `@solana/kit` with `maxSupportedTransactionVersion` set to `MAX_PARSED_TRANSACTION_VERSION`, and SHALL NOT use web3.js `Connection` for that fetch. web3.js validates the response version against a `'legacy' | 0 | 1` superstruct union, so it throws on a v2 response rather than rendering it, and its `VersionedMessage` cannot represent a v2 message at all.

The kit response SHALL be adapted into the web3.js-shaped `ParsedTransactionWithMeta` the page's components already consume, with one exception. Each token balance SHALL be a `TransactionTokenBalance`, which holds the raw amount as a `bigint` in `tokenAmount` and has no `uiTokenAmount` and no `programId`. A v2 response SHALL keep the version 2, which web3.js's `TransactionVersion` type does not list. Numeric fields the RPC serves as `bigint` (slot, block time, fee, lamport balances, compute units consumed) SHALL be narrowed to `number`, and `costUnits` SHALL be preserved even though kit does not declare it.

#### Scenario: v1 transaction on a cluster that has them

- **WHEN** the detail page loads a transaction whose version is 1
- **THEN** the page SHALL render it fully rather than erroring or reporting it as not found

#### Scenario: Legacy and v0 transactions

- **WHEN** the detail page loads a legacy or v0 transaction
- **THEN** it SHALL render the fee, transaction cost and compute units

#### Scenario: Token balance above 2^53 base units

- **WHEN** a token balance of a mint with no scaled UI amount multiplier holds more than 2^53 base units
- **THEN** its row SHALL show every digit of the amount

#### Scenario: Cluster that predates v1

- **WHEN** the RPC node holds no v1 transactions
- **THEN** requesting a ceiling of `MAX_PARSED_TRANSACTION_VERSION` SHALL be inert, because the node compares that ceiling only against the versions it actually holds

### Requirement: Raw transaction bytes SHALL be retained verbatim, and a message web3.js cannot decode SHALL fail the fetch

The raw transaction provider SHALL retain the message bytes exactly as served by the RPC, and the download action SHALL write those bytes rather than re-serializing a parsed message. This keeps the download byte-identical to the transaction on chain for every version.

The raw fetch SHALL populate the web3.js `VersionedMessage` and decompiled `TransactionMessage` views for every version. When web3.js cannot decode bytes that kit accepted, the fetch SHALL report the error and fail, and the inspector SHALL show the fetch error rather than render a substitute message.

#### Scenario: Downloading a v1 transaction

- **WHEN** a user downloads a v1 transaction from the summary card
- **THEN** the written bytes SHALL equal the message bytes the RPC served

#### Scenario: Inspecting a v1 transaction

- **WHEN** a user opens the inspector for a v1 transaction
- **THEN** the inspector SHALL render it from the web3.js views of the message bytes the RPC served

#### Scenario: Inspecting a transaction web3.js cannot decode

- **WHEN** web3.js cannot decode the message bytes of a fetched transaction
- **THEN** the fetch SHALL fail, and the inspector SHALL show that it failed to fetch the transaction

