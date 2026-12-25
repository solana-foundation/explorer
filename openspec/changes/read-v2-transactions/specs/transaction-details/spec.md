## ADDED Requirements

### Requirement: The transaction page SHALL find and render a v2 transaction by its hex transaction ID or index key

The transaction page SHALL accept the 64-char hex transaction ID of a v2 transaction in either case. It SHALL also accept the base58 index key. Every RPC lookup SHALL send the base58 index key. The summary card SHALL apply the v1 config, fee and size rules to a v2 transaction. For a v2 transaction it SHALL show the hex transaction ID in a "Transaction ID" row and no "Signature" row. Other versions SHALL keep the "Signature" row.

#### Scenario: v2 transaction by hex transaction ID

- **WHEN** a user opens `/tx/<transaction ID>` on a cluster that serves v2
- **THEN** the summary card SHALL render the transaction with version `V2`
- **AND** the size row SHALL show the limit that `useTransactionSizeLimit` returns, as for a v1 transaction

#### Scenario: RPC lookup of a hex transaction ID

- **WHEN** the path holds the hex transaction ID of a v2 transaction
- **THEN** every RPC lookup SHALL send the base58 index key of that ID

#### Scenario: v2 transaction ID row

- **WHEN** a user opens a v2 transaction by its hex transaction ID or its index key
- **THEN** the summary card SHALL show the hex transaction ID in a "Transaction ID" row
- **AND** it SHALL show no "Signature" row, also before the raw transaction loads

#### Scenario: Signature row of a legacy, v0 or v1 transaction

- **WHEN** a user opens a legacy, v0 or v1 transaction
- **THEN** the summary card SHALL show its first signature in a "Signature" row
- **AND** it SHALL show no "Transaction ID" row
