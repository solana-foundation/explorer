## MODIFIED Requirements

### Requirement: The priority fee SHALL be read where declared and derived otherwise

The projection SHALL take a v1 transaction's priority fee from its message config, and SHALL use 0 when the config declares none, because the `TransactionConfigMask` section of [SIMD-0385](https://github.com/solana-foundation/solana-improvement-documents/blob/1974773ff2279699b534e41934248c40a1413bfa/proposals/0385-transaction-v1.md) sets an undeclared priority fee to 0. For a legacy or v0 transaction, which carries no total priority fee, the projection SHALL derive it by subtracting 5,000 lamports per signature from the total fee, floored at zero.

#### Scenario: v1 transaction declaring a priority fee

- **WHEN** a v1 message declares a total priority fee
- **THEN** the projection SHALL use that figure rather than deriving one from the summed fee

#### Scenario: v1 transaction declaring no priority fee

- **WHEN** a v1 message declares no priority fee
- **THEN** the projection SHALL use a priority fee of 0 rather than deriving one from the summed fee

#### Scenario: transaction paying only the base fee

- **WHEN** a single-signer legacy or v0 transaction paid exactly 5,000 lamports
- **THEN** the derived priority fee SHALL be zero
