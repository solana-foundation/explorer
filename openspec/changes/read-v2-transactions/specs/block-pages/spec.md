## ADDED Requirements

### Requirement: The block page SHALL list v2 transactions and link each by its index key

The block page SHALL decode v2 transactions from the block's wire bytes, count them under "Transaction Versions", and filter them with `version=2`. Each v2 row SHALL link to the transaction page by the base58 index key of its transaction ID.

#### Scenario: Block with a v2 transaction

- **WHEN** a block holds a v2 transaction
- **THEN** its row SHALL link to `/tx/<index key>`
- **AND** "Transaction Versions" SHALL count it as v2
