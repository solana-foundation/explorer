# squads-vault-check Specification

## Purpose
The Explorer checks whether a program's upgrade authority is a Squads vault through its own cached API route, so the browser never calls the Squads multisig API.
## Requirements
### Requirement: The browser SHALL reach the Squads vault check only through the Explorer route

The browser SHALL request `GET /api/squads-vault-check/[address]` and SHALL NOT call the Squads multisig API, so that the CDN caches each answer for all browsers.

#### Scenario: Program page on mainnet

- **WHEN** a mainnet program page looks up its upgrade authority
- **THEN** the browser SHALL request `/api/squads-vault-check/<authority>`

#### Scenario: Program page on another cluster

- **WHEN** the cluster is not mainnet
- **THEN** the browser SHALL make no lookup request and SHALL show no Program Multisig tab

### Requirement: The route SHALL map the Squads answer to the Explorer vault check body

The route SHALL answer `{ isSquad: true, multisig, version }` for a vault, and `{ isSquad: false }` for an address that is not a vault, whatever shape the Squads multisig API answers.

#### Scenario: Address is a vault

- **WHEN** the Squads multisig API answers `200` with a multisig in `address` that differs from the requested address, and `v3` or `v4` in `metadata.version`
- **THEN** the route SHALL answer `200 { isSquad: true, multisig: <address>, version: <metadata.version> }`

#### Scenario: Address is a multisig

- **WHEN** the Squads multisig API answers `200` with the requested address in `address`, and `v3` or `v4` in `metadata.version`
- **THEN** the route SHALL answer `200 { isSquad: false }`

#### Scenario: Squads multisig API finds no vault

- **WHEN** the Squads multisig API answers `400`
- **THEN** the route SHALL answer `200 { isSquad: false }`

### Requirement: The route SHALL answer a failed vault check with 200 and an unknown result

The route SHALL answer `200 { isSquad: null }` when the Squads multisig API answers a non-OK status other than `400`, answers a body that is not JSON, answers JSON that fails validation, does not answer within 5 seconds, or cannot be reached.

#### Scenario: Squads multisig API answers 502

- **WHEN** the Squads multisig API answers `502`
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Squads multisig API does not answer in time

- **WHEN** the Squads multisig API does not answer within 5 seconds
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Squads multisig API answers a body that is not JSON

- **WHEN** the Squads multisig API answers `200` with a body that is not JSON
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Squads multisig API body fails validation

- **WHEN** the Squads multisig API answers `200` with JSON that has no address in `address` or no `v3` or `v4` in `metadata.version`
- **THEN** the route SHALL answer `200 { isSquad: null }`

#### Scenario: Browser receives an unknown result

- **WHEN** the route answers `200 { isSquad: null }`
- **THEN** the program page SHALL show no Program Multisig tab and no multisig badge

### Requirement: The route SHALL cache each outcome for a fixed time

The route SHALL set `Cache-Control` for the browser and the CDN by outcome: 24 hours for a vault, 4 hours for an address that is not a vault, 1 hour for a failed vault check, and no caching for an invalid address. The CDN MAY serve a stale vault or not-a-vault answer for 1 more hour while it revalidates.

#### Scenario: Address is a vault

- **WHEN** the route answers `isSquad: true`
- **THEN** the route SHALL allow caching for 24 hours, and serving a stale answer for 1 more hour while it revalidates

#### Scenario: Address is not a vault

- **WHEN** the route answers `isSquad: false`
- **THEN** the route SHALL allow caching for 4 hours, and serving a stale answer for 1 more hour while it revalidates

#### Scenario: Vault check fails

- **WHEN** the route answers `isSquad: null`
- **THEN** the route SHALL allow caching for 1 hour

#### Scenario: Address is not a public key

- **WHEN** the `address` path segment is not a valid public key
- **THEN** the route SHALL answer `400` with `no-store`

### Requirement: The route SHALL log a Squads multisig API failure as a warning, and report JSON that fails validation to Sentry

The route SHALL log a non-OK status other than `400`, a body that is not JSON, a timeout or a network error with `Logger.warn` and without Sentry. The route SHALL report JSON that fails validation with `Logger.error` and Sentry.

#### Scenario: Vault check fails for a reason other than validation

- **WHEN** the Squads multisig API answers a non-OK status other than `400`, answers a body that is not JSON, does not answer in time, or cannot be reached
- **THEN** the route SHALL log a warning and SHALL NOT report to Sentry

#### Scenario: Squads multisig API body fails validation

- **WHEN** the Squads multisig API answers `200` with JSON that fails validation
- **THEN** the route SHALL log an error and SHALL report it to Sentry

