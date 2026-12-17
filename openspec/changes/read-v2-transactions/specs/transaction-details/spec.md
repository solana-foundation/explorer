## ADDED Requirements

### Requirement: The transaction page SHALL find and render a v2 transaction by its index key

The transaction page SHALL look up a v2 transaction by its base58 index key, the string the RPC returns for it. It SHALL also accept the 64-char hex transaction ID in either case, and send the matching base58 index key to the RPC. The summary card SHALL apply the v1 config, fee and size rules to a v2 transaction.

#### Scenario: v2 transaction by base58 index key

- **WHEN** a user opens `/tx/<index key>` on a cluster that serves v2
- **THEN** the summary card SHALL render the transaction with version `V2`
- **AND** the size row SHALL show the limit of `V1_TRANSACTION_SIZE_LIMIT`

#### Scenario: v2 transaction by hex transaction ID

- **WHEN** the path holds the hex transaction ID of a v2 transaction
- **THEN** every RPC lookup SHALL send the base58 index key of that ID
