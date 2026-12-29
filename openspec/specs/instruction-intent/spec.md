# instruction-intent Specification

## Purpose
The Explorer shows the intent of an instruction on its card and in a list of the transaction's top-level instructions. An intent is the sRFC 39 sentence that `@codama/dynamic-instructions` builds from the program's Program Metadata IDL.
## Requirements
### Requirement: Intents come only from the Program Metadata IDL

An intent SHALL be built only from the program's Program Metadata IDL, read through the shared `useProgramIdls`
request. The Anchor IDL MUST NOT be used. A Codama IDL MUST pass `validateCodamaVersion` before use.

#### Scenario: The program has no usable IDL

- **WHEN** the program has no Program Metadata IDL, has an Anchor IDL only, or has a Codama IDL without templates
- **THEN** the card MUST show the dashed Intent button and the `no-metadata` reason

#### Scenario: The IDL fetch fails

- **WHEN** the IDL request fails, also while SWR retries it
- **THEN** the card MUST show the `idl-failed` reason, not `no-metadata`

#### Scenario: The Codama major version differs

- **WHEN** the Program Metadata IDL has a Codama major version other than the supported one
- **THEN** the card MUST show the `malformed-metadata` reason

### Requirement: Untrusted metadata never breaks the page

A throw from the instruction parse, the account plan, or the intent computation SHALL be caught and MUST resolve to
the `malformed-metadata` reason, without a Retry. A failed load of the `@codama/dynamic-instructions` chunk is not a
metadata error.

#### Scenario: The parser throws on a malformed IDL

- **WHEN** `parseInstruction` throws for a top-level or inner instruction
- **THEN** that card MUST show `malformed-metadata`, and the other cards and the page MUST keep rendering

### Requirement: Account reads start on the first open and are shared

Account reads and the intent computation SHALL start only after the first open of a card or of the transaction
intents list. Account reads MUST be cached by the sorted address set, and computations by instruction content, per
cluster and RPC URL.

#### Scenario: A closed card

- **WHEN** a card with an intent is not opened and the transaction intents list is not opened
- **THEN** no account is fetched and no intent is computed

#### Scenario: Two instructions read one mint

- **WHEN** two cards open whose intents both read only the same mint
- **THEN** the mint MUST be fetched in one `getMultipleAccounts` call

#### Scenario: Two equal instructions

- **WHEN** two cards open with the same program, accounts, and data
- **THEN** the intent MUST be computed once

### Requirement: Retry only for the account read and the SDK load

The panel SHALL offer Retry only for a failed account read and a failed load of the `@codama/dynamic-instructions`
chunk. A Retry MUST show the loading state until the read or the load settles. A card whose instruction cannot be
loaded SHALL show the failed state without Retry.

#### Scenario: The account read fails

- **WHEN** the account read fails
- **THEN** the panel MUST show Retry, and a click MUST show the loading state, then the sentence on success

#### Scenario: The SDK chunk fails to load

- **WHEN** the `@codama/dynamic-instructions` chunk fails to load on the first open
- **THEN** the panel MUST show Retry, and a click MUST show the loading state, then the sentence on success

#### Scenario: The raw transaction fetch fails

- **WHEN** the raw transaction fetch fails
- **THEN** every top-level and inner card of an RPC-parsed instruction whose Program Metadata IDL carries intent
  templates MUST show the failed state without Retry

#### Scenario: The inner instructions do not resolve

- **WHEN** the raw transaction loads but its inner instructions cannot be resolved
- **THEN** the inner card of an RPC-parsed instruction MUST show the failed state without Retry

### Requirement: A withheld sentence falls back to the intent label

When the SDK withholds the interpolated sentence, the panel SHALL show the short intent label with a note that the
rows below carry the details. When the sentence uses account data, the panel SHALL say the data is current, not
from the transaction's slot.

#### Scenario: The mint account is missing

- **WHEN** a `mintTo` intent reads a mint that no longer exists
- **THEN** the panel MUST show "Mint tokens" with the fill-in note

### Requirement: Each card shows only its own intent

Every top-level and inner instruction card SHALL show the intent of its own instruction. An inner card renders
inside its parent card, and it MUST NOT show the parent's intent.

#### Scenario: An inner card

- **WHEN** an inner instruction card renders inside its parent card
- **THEN** the inner card MUST render the Intent button, and a click MUST open the inner card's intent row

#### Scenario: An instruction the RPC did not parse

- **WHEN** the card's instruction is in byte form, as on every Inspector card
- **THEN** the intent MUST be built from that instruction, without a wait for the raw transaction

#### Scenario: The raw inner instruction belongs to another program

- **WHEN** the raw inner instruction at the card's position has a program other than the card's program
- **THEN** the card MUST show "Intent failed to load", not the `no-instruction-intent` reason

### Requirement: The transaction intents list summarizes the top-level instructions

The Summary card of the transaction page and the Overview card of the Inspector SHALL list the intent of every
top-level instruction in message order. The list MUST start collapsed. A row and a card for the same instruction
MUST share the account read and the intent computation.

#### Scenario: The list stays collapsed

- **WHEN** the page loads and the list is not opened
- **THEN** the list shows the instruction count, no account is fetched, and no intent is computed

#### Scenario: The list is open

- **WHEN** the reader opens the list
- **THEN** the list MUST show "Intents may use current account data, which can differ from the time of this
  transaction." below the rows

#### Scenario: A card and a row for one instruction

- **WHEN** the list and the card of the same instruction both open
- **THEN** the intent MUST be computed once

#### Scenario: The intent is unavailable

- **WHEN** an instruction has no intent, for any reason
- **THEN** its row MUST show the program name, the instruction name when the program's IDL names it, and "intent unavailable", and the reason stays on the card

#### Scenario: The intent of a row fails

- **WHEN** the intent of a row takes the failed state, for any cause
- **THEN** the row MUST show the program name, the instruction name when the program's IDL names it, "intent
  unavailable", and Retry when the failure has one, and the failure text stays on the card

#### Scenario: A row of an instruction the RPC did not parse

- **WHEN** the RPC did not parse a top-level instruction
- **THEN** its row MUST build the intent from that instruction, without a wait for the raw transaction

#### Scenario: The raw instruction of a row belongs to another program

- **WHEN** the raw instruction at the row's position has a program other than the row's program
- **THEN** the row MUST NOT build an intent from that instruction, and it MUST show "intent unavailable"

#### Scenario: Inner instructions

- **WHEN** the transaction has inner instructions
- **THEN** the list MUST NOT show rows for them

#### Scenario: A row links to its card

- **WHEN** the reader clicks the number of a row and the section with the instruction cards is expanded
- **THEN** the page MUST scroll to the card of that instruction

#### Scenario: An Inspector lookup table is not found

- **WHEN** an address lookup table of the inspected message is not found or is not a lookup table
- **THEN** the Inspector MUST show the error card "Could not load address lookup table: <table address>", not a
  loading card

