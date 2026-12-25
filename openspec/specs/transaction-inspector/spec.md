# transaction-inspector Specification

## Purpose
The inspector renders v1 transactions from every entry path.
## Requirements
### Requirement: v1 transactions SHALL render in the inspector through every entry path

A v1 message SHALL be accepted by the permalink fetch, the `?message=` URL parameter, and the pasted-input path. Legacy, v0 and v1 messages SHALL take one decode path: kit decodes the bytes, and the cards read web3.js's `VersionedMessage` view of them.

#### Scenario: v1 permalink

- **WHEN** a fetched transaction decodes as v1
- **THEN** the inspector SHALL render the overview, accounts, signatures, and instructions cards from its web3.js view

#### Scenario: v1 pasted or linked message

- **WHEN** a pasted or URL-supplied message carries the v1 wire prefix
- **THEN** the inspector SHALL render it rather than reporting a decode error

#### Scenario: bytes kit cannot decode

- **WHEN** kit cannot decode a pasted or URL-supplied message
- **THEN** the inspector SHALL keep the input open and say that the transaction could not be decoded

#### Scenario: v1 message with an invalid header

- **WHEN** kit decodes a v1 message whose header is invalid
- **THEN** the overview card SHALL render the version row without resource limit rows, and the instructions section SHALL show the decode error

### Requirement: v1 resource limits SHALL render in the overview card

The overview card SHALL render a version row for every message it renders. For a v1 message it SHALL render four resource limit rows: compute unit limit, total priority fee, loaded accounts data size limit and heap size. Each row SHALL show the effective value, so a limit the message config omits shows its v1 default. The priority fee SHALL be labelled as a total, matching the detail page's presentation.

#### Scenario: v1 message that sets some limits

- **WHEN** a v1 message sets only some resource limits
- **THEN** the overview card SHALL render all four limit rows, with the v1 default for each limit the message omits

#### Scenario: legacy or v0 message

- **WHEN** the inspected message is legacy or v0
- **THEN** the overview card SHALL render the version row and no resource limit rows

### Requirement: The address table lookups card SHALL NOT render for v1

A v1 message carries static accounts only, so the inspector SHALL omit the lookups card rather than render an empty table.

#### Scenario: v1 message

- **WHEN** the inspected transaction is v1
- **THEN** no address table lookups card SHALL appear

### Requirement: Inspector operations SHALL use kit's encoding of the message

Simulation SHALL send kit's encoding of the decoded message, never a web3.js re-encoding. A pasted or URL-supplied message SHALL be replaced by kit's re-encoding of it before any card or operation reads it, so bytes past the end of the message are dropped and length prefixes take their shortest form.

#### Scenario: simulating a v1 transaction

- **WHEN** the simulator encodes a v1 message for the RPC
- **THEN** the wire transaction SHALL use the v1 message-first envelope, byte-equal to kit's encoding of the same unsigned transaction, never the legacy signatures-first envelope

#### Scenario: reporting a v1 transaction's size

- **WHEN** the overview card computes a v1 transaction's size
- **THEN** it SHALL use the v1 envelope layout, which has no signature-count byte, and the v1 limit that `useTransactionSizeLimit` returns for the SIMD-0742 feature gate state

#### Scenario: pasted message with bytes past its end

- **WHEN** a pasted or URL-supplied message carries bytes past the end of the message
- **THEN** the inspector SHALL drop them before any card or operation reads the message

