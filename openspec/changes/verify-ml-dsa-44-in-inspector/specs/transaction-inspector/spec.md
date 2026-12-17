## ADDED Requirements

### Requirement: The inspector SHALL verify an ML-DSA-44 signer by its address and its signature

The inspector SHALL report an ML-DSA-44 signature as valid only when its public key and bump derive the signer's address off the Ed25519 curve, and the signature verifies over the message bytes with version byte `0x82`, with the signer's address as the ML-DSA context. The ML-DSA-44 verifier SHALL load on demand, and only for a signer whose address matches.

#### Scenario: Valid ML-DSA-44 signer

- **WHEN** a signer's public key and bump derive its address, and the signature verifies
- **THEN** the Signatures card SHALL show the signature as valid

#### Scenario: Public key and bump derive another address

- **WHEN** a signer's public key and bump derive an address other than the signer's, or an address on the Ed25519 curve
- **THEN** the Signatures card SHALL show the signature as invalid
- **AND** the ML-DSA-44 verifier SHALL not load

#### Scenario: Signature made with another context

- **WHEN** a signer's public key and bump derive its address, and the signature verifies only with an empty context or with another address as the context
- **THEN** the Signatures card SHALL show the signature as invalid

#### Scenario: Verifier fails to load

- **WHEN** the ML-DSA-44 verifier chunk fails to load
- **THEN** the Signatures card SHALL show that the verifier failed to load, not that the signature is invalid
