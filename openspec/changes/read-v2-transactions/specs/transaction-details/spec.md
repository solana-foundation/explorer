## ADDED Requirements

### Requirement: The transaction page SHALL find and render a v2 transaction by its index key

The transaction page SHALL look up a v2 transaction by its base58 index key, the string the RPC returns for it. It SHALL also accept the 64-char hex transaction ID in either case, and send the matching base58 index key to the RPC. The summary card SHALL apply the v1 config, fee and size rules to a v2 transaction. For a v2 transaction it SHALL show the hex transaction ID in a "Transaction ID" row and label the base58 key "Index key". Other versions SHALL keep the "Signature" row.

#### Scenario: v2 transaction by base58 index key

- **WHEN** a user opens `/tx/<index key>` on a cluster that serves v2
- **THEN** the summary card SHALL render the transaction with version `V2`
- **AND** the size row SHALL show the limit of `V1_TRANSACTION_SIZE_LIMIT`

#### Scenario: v2 transaction by hex transaction ID

- **WHEN** the path holds the hex transaction ID of a v2 transaction
- **THEN** every RPC lookup SHALL send the base58 index key of that ID

#### Scenario: v2 transaction ID and index key rows

- **WHEN** a user opens a v2 transaction by its index key or its hex transaction ID
- **THEN** the summary card SHALL show the hex transaction ID in a "Transaction ID" row
- **AND** it SHALL show the base58 index key in an "Index key" row in place of the "Signature" row

#### Scenario: Signature row of a legacy, v0 or v1 transaction

- **WHEN** a user opens a legacy, v0 or v1 transaction
- **THEN** the summary card SHALL show its first signature in a "Signature" row
- **AND** it SHALL show no "Transaction ID" row
