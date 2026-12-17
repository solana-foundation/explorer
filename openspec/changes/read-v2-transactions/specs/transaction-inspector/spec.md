## ADDED Requirements

### Requirement: The inspector SHALL decode and simulate a v2 transaction

The inspector SHALL decode a v2 message from a copy with version byte `0x81`, and SHALL use the signed `0x82` bytes for Ed25519 signature checks, the wire size and simulation.

#### Scenario: Inspecting a v2 transaction

- **WHEN** a user opens `/tx/<transaction ID>/inspect` for a v2 transaction
- **THEN** the inspector SHALL show the version as v2, its resource limits and its accounts
- **AND** the wire size SHALL count one scheme-prefixed signature entry per signer

#### Scenario: Ed25519 signer of a v2 transaction

- **WHEN** a v2 transaction has an Ed25519 signer with a valid signature over the `0x82` message bytes
- **THEN** the Signatures card SHALL show that signature as valid

#### Scenario: Signatures URL param of a v2 message

- **WHEN** the `signatures` URL param of a v2 message holds a string that is neither an Ed25519 signature nor an ML-DSA-44 entry
- **THEN** the inspector SHALL drop the `signatures` param from the URL
- **AND** the inspector SHALL still show the message

#### Scenario: Simulating a v2 transaction

- **WHEN** a user simulates a v2 message in the inspector
- **THEN** the request SHALL send the `0x82` message bytes followed by one 65-byte Ed25519 entry of zeros per signer
