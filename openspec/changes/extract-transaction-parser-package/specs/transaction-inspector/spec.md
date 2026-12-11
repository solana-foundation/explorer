## MODIFIED Requirements

### Requirement: v1 resource limits SHALL render in the overview card

The overview card SHALL render a version row for every transaction version. For a v1 message it SHALL render four resource limit rows: compute unit limit, total priority fee, loaded accounts data size limit and heap size. Each row SHALL show the effective value, so a limit the message config omits shows its v1 default. The priority fee SHALL be labelled as a total, matching the detail page's presentation.

#### Scenario: v1 message that sets some limits

- **WHEN** a v1 message sets only some resource limits
- **THEN** the overview card SHALL render all four limit rows, with the v1 default for each limit the message omits

#### Scenario: legacy or v0 message

- **WHEN** the inspected message is legacy or v0
- **THEN** the overview card SHALL render the version row and no resource limit rows
