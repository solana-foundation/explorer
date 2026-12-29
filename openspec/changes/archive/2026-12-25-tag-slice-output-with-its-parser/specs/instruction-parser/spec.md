# instruction-parser

## ADDED Requirements

### Requirement: Slice output names its parser

The dispatcher MUST set `parser` on every result that a slice produced, to the `InstructionParser` that produced it. It MUST NOT set `parser` on an RPC object that it passes through.

#### Scenario: Byte path tags slice output

- **WHEN** `fromTransactionInstruction(ix)` decodes `ix` with a registered parser
- **THEN** the result MUST carry that parser as `parser`

#### Scenario: RPC path tags slice output

- **WHEN** `fromParsedInstruction(ix)` finds a slice whose `fromParsed` accepts `ix`
- **THEN** the result MUST carry that parser as `parser`

#### Scenario: Pass-through carries no parser

- **WHEN** `fromParsedInstruction(ix)` finds no slice, or the slice's `fromParsed` returns `undefined`
- **THEN** the dispatcher MUST return `ix` reference-equal
- **AND** `isParsedBy` MUST return `false` for it

### Requirement: Routed cards take the slice type

A card that the router reaches through `parsedBy` MUST receive only output that `isParsedBy` accepts for its slice's parsers, and it MUST NOT validate `parsed` again.

#### Scenario: Slice rejects an RPC payload

- **WHEN** the System slice rejects an RPC payload
- **THEN** the router MUST render the Unknown card
- **AND** the System card MUST NOT render
- **AND** the router MUST report the payload to Sentry

## MODIFIED Requirements

### Requirement: Per-program parser slices

Each supported Solana program SHALL have an `InstructionParser<P>` value, where `P extends ParsedInstructionInfo` is the slice's canonical shape. The value SHALL be exported from the program's feature slice under `app/features/`, or from `@explorer/parsers/programs/<program>`. A slice created to decode a program SHALL be named `decode-instruction-<program>`. The prefix (not bare `instruction-`) keeps these decoder slices distinct from other instruction-related features and signals that they operate on raw buffer data. A feature that already owns the program's cards, such as `mpl-token-metadata`, keeps its name.

The parser SHALL set `programId` (base58) and `programLabel` matching the RPC `program` field. It SHALL implement `fromTransaction(ix: KitInstruction): P | undefined` and MAY implement `fromParsed(ix: ParsedInstruction): P | undefined`. Slice internals MUST NOT import `@solana/web3.js` types — the bridge is `KitInstruction` from `@/app/shared/lib/web3js-compat`.

Because `fromTransaction` takes a `KitInstruction` — a single decoded instruction — a slice is **agnostic to the enclosing message variant**. Whether the source was a `LegacyMessage` or a `VersionedMessage`, and whether the inspector obtained it by signature or as a wire-format message, the message is decompiled to per-instruction `TransactionInstruction`s and normalised to `KitInstruction` *before* any slice runs. No slice sees, or needs to branch on, the legacy/versioned distinction. This change therefore does **not** require migrating message decoding to `@solana/kit` wholesale — legacy and versioned messages both reduce to the same per-instruction input, so the two can be migrated independently of (and after) this change.

#### Scenario: RPC-parsed program publishes both paths

- **WHEN** a slice handles a program the RPC pre-parses (System, SPL Token, Token-2022, Associated Token)
- **THEN** the slice MUST publish both `fromTransaction` and `fromParsed`
- **AND** both paths MUST produce the same `SliceParsed` for the same logical instruction

#### Scenario: Non-RPC-parsed program omits fromParsed

- **WHEN** a slice handles a program the RPC does not pre-parse
- **THEN** the slice MUST publish only `fromTransaction`
- **AND** the dispatcher's `fromParsedInstruction` MUST pass that program's input through unchanged


## REMOVED Requirements

### Requirement: Compat layer is transitional

**Reason**: The cards no longer take a synthetic `ParsedTransaction`. `toParsedInstruction` is deleted, and `toParsedTransaction` has no caller in the app.

**Migration**: None. The web3.js to kit conversions stay in `@explorer/parsers/compat`.
