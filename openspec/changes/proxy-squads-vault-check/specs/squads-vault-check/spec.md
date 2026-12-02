## ADDED Requirements

### Requirement: The browser SHALL reach the Squads vault check only through the Explorer route

The browser SHALL request `GET /api/squads-vault-check/[address]` and SHALL NOT call the Squads vault check API, as the [Vault Check](https://docs.squads.so/main/development/api/vault-check) page requires.

#### Scenario: Program page on mainnet

- **WHEN** a mainnet program page looks up its upgrade authority
- **THEN** the browser SHALL request `/api/squads-vault-check/<authority>`

#### Scenario: Program page on another cluster

- **WHEN** the cluster is not mainnet
- **THEN** the browser SHALL make no lookup request and SHALL show no Program Multisig tab

### Requirement: The route SHALL answer a failed vault check with 200 and an unknown result

The route SHALL answer `200 { isSquad: null }` when the Squads API answers a non-OK status, answers a body that is not JSON, answers a body with an `error` field, answers JSON that is not a vault check response, does not answer within 5 seconds, or cannot be reached.

#### Scenario: Squads API answers 502

- **WHEN** the Squads API answers `502`
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Squads API answers an error body

- **WHEN** the Squads API answers `200` with a body that has an `error` field
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Squads API does not answer in time

- **WHEN** the Squads API does not answer within 5 seconds
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Squads API answers a body that is not JSON

- **WHEN** the Squads API answers `200` with a body that is not JSON
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Squads API body is not a vault check response

- **WHEN** the Squads API answers `200` with JSON that fails validation
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Browser receives an unknown result

- **WHEN** the route answers `200 { isSquad: null }`
- **THEN** the program page SHALL show no Program Multisig tab and no multisig badge

### Requirement: The route SHALL cache each outcome for a fixed time

The route SHALL set `Cache-Control` for the browser and the CDN by outcome: 24 hours for a vault, 4 hours for an address that is not a vault, 2 hours for an `error` body, 1 hour for any other failed vault check, and no caching for an invalid address.

#### Scenario: Address is a vault

- **WHEN** the Squads API answers `isSquad: true`
- **THEN** the route SHALL allow caching for 24 hours

#### Scenario: Address is not a vault

- **WHEN** the Squads API answers `isSquad: false`
- **THEN** the route SHALL allow caching for 4 hours

#### Scenario: Squads API answers an error body for an address

- **WHEN** the Squads API answers `200` with a body that has an `error` field
- **THEN** the route SHALL allow caching for 2 hours

#### Scenario: Vault check fails

- **WHEN** the Squads API answers a non-OK status, answers a body that is not JSON, answers JSON that fails validation, does not answer in time, or cannot be reached
- **THEN** the route SHALL allow caching for 1 hour

#### Scenario: Address is not a public key

- **WHEN** the `address` path segment is not a valid public key
- **THEN** the route SHALL answer `400` with `no-store`

### Requirement: The route SHALL log a Squads API failure as a warning without Sentry

The route SHALL log a non-OK status, a body that is not JSON, an `error` body, a timeout or a network error with `Logger.warn` and without Sentry. The route SHALL report JSON that fails validation with `Logger.error` and Sentry.

#### Scenario: Squads API answers 502

- **WHEN** the Squads API answers `502`
- **THEN** the route SHALL log a warning and SHALL NOT report to Sentry

#### Scenario: Squads API answers a body that is not JSON

- **WHEN** the Squads API answers `200` with a body that is not JSON
- **THEN** the route SHALL log a warning and SHALL NOT report to Sentry

#### Scenario: Squads API body fails validation

- **WHEN** the Squads API answers `200` with JSON that fails validation
- **THEN** the route SHALL log an error and SHALL report it to Sentry
