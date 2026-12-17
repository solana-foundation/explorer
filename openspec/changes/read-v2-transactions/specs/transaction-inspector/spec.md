## ADDED Requirements

### Requirement: The inspector SHALL show an error card for a v2 transaction

The inspector SHALL render the error card "The inspector does not support v2 transactions yet" for a v2 transaction, until it can decode the v2 message and verify ML-DSA-44 signatures.

#### Scenario: Inspecting a v2 transaction

- **WHEN** a user opens `/tx/<transaction ID>/inspect` for a v2 transaction
- **THEN** the inspector SHALL render the error card instead of the transaction
