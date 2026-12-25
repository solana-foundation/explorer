## MODIFIED Requirements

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

## RENAMED Requirements

- FROM: `### Requirement: Raw transaction bytes SHALL be retained verbatim, and the inspector SHALL refuse versions it cannot render`
- TO: `### Requirement: Raw transaction bytes SHALL be retained verbatim, and a message web3.js cannot decode SHALL fail the fetch`
