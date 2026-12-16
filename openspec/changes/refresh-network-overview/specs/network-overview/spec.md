## ADDED Requirements

### Requirement: Inspect throughput history

The dashboard SHALL expose each sample's age and throughput to keyboard and pointer users.

#### Scenario: Inspect an earlier sample

- **WHEN** a reader moves left twice from the latest sample in the 30-minute view
- **THEN** the chart reports the interval beginning three minutes ago and its TPS or an explicit missing value

### Requirement: Limit activity requests

The activity feed SHALL load at most five blocks initially and one block per refresh after the first successful load.

#### Scenario: Refresh a visible dashboard

- **WHEN** a new slot becomes available after the initial load
- **THEN** the feed requests one block and retains up to four previous rows

#### Scenario: Pause a hidden dashboard

- **WHEN** the document is hidden
- **THEN** the feed sends no new requests until the document becomes visible

### Requirement: Search and compare the network

The home page SHALL display the cluster selector, global search, USD price, block height, slot duration and transaction count above the throughput and epoch charts.

#### Scenario: Price unavailable

- **WHEN** the hourly SOL price request fails and network samples are available
- **THEN** the price displays an unavailable state and the network charts remain usable
