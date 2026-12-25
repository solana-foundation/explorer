# instruction-parser Specification

## Purpose
The Explorer parses instructions with one parser per program, shared by the transaction page and the inspector.
## Requirements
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

### Requirement: Dispatcher contract

The entity at `app/entities/instruction-parser/` SHALL expose a factory `createInstructionParserDispatcher(parsers)` that throws on duplicate `programId`. The returned dispatcher SHALL expose:

- `canHandle(programId): boolean`
- `fromTransactionInstruction(ix): DispatchResult | undefined`
- `fromParsedInstruction(ix): SliceParsedInstruction | ParsedInstruction`
- `getInstructionParser(programId): InstructionParser | undefined`

`canHandle` is a cheap, parse-free predicate that lets a caller decide whether to route an instruction through a slice **before** attempting a decode. It MUST be a pure registration lookup (`true` iff a slice is registered for `programId`) and MUST NOT run the parser — so it cannot become a second source of truth that drifts from what `fromTransaction`/`fromParsed` actually accept. Because every slice implements `fromTransaction` (only `fromParsed` is optional), `canHandle === true` means the byte path can decode that program; to test the RPC path specifically, inspect `getInstructionParser(programId)?.fromParsed`.

`DispatchResult` is `SliceParsedInstruction | ParsedInstruction | UnparsedInstruction` where `UnparsedInstruction = { unknown: true; programLabel: string; programId: PublicKey }` — named as a sibling of `ParsedInstruction` so the union reads as two parallel outcomes of one decode attempt (a successfully parsed instruction, or one whose program is known but whose discriminator the slice could not decode), not two unrelated shapes. The dispatcher MUST be pure and MUST NOT hold module-level state. It is delivered to consumers via `InstructionParserProvider` / `useInstructionParser`; the hook MUST throw when used outside the provider.

#### Scenario: canHandle reflects registration only

- **WHEN** `canHandle(programId)` is called
- **THEN** it MUST return `true` iff a slice is registered for that `programId`
- **AND** it MUST NOT invoke `fromTransaction` or `fromParsed` (no allocation, no superstruct validation)

#### Scenario: No parser registered

- **WHEN** `fromTransactionInstruction(ix)` is called for a program with no registered parser
- **THEN** the dispatcher MUST return `undefined`
- **AND** callers MUST render the PMP card or the raw stake card when one of them takes the instruction, else the IDL card when an IDL decodes the instruction, and `UnknownDetailsCard` otherwise

#### Scenario: Parser exists, discriminator unknown

- **WHEN** the registered parser's `fromTransaction` returns `undefined`
- **THEN** the dispatcher MUST return `{ unknown: true, programLabel, programId }`
- **AND** callers MAY branch on `programLabel` to render a program-aware fallback card (e.g. MPL's "Unknown Instruction")

#### Scenario: fromParsedInstruction passes unknown input through

- **WHEN** `fromParsedInstruction(ix)` is called for a program with no slice, or the slice's `fromParsed` returns `undefined`
- **THEN** the dispatcher MUST return the input reference-equal to what was passed in

### Requirement: Single shared dispatcher

Every page that renders instruction cards SHALL consume the dispatcher exported from `app/tx/instruction-parser-dispatcher.ts`. The provider is wrapped once in `app/tx/layout.tsx` (the common ancestor of `/tx/[signature]`, `/tx/inspector`, and `/tx/[signature]/inspect`) via the `TxInstructionParserProvider` client component, so every `/tx` route inherits it and no page wraps its own. Routes needing a different parser set MUST compose their own via `createInstructionParserDispatcher` rather than mutating the shared list.

#### Scenario: Adding a new program

- **WHEN** a new program slice is added under `app/features/decode-instruction-*/`
- **THEN** its parser is appended to the shared dispatcher's `parsers` list
- **AND** every `/tx` route picks up the new program through the layout provider with no further changes

#### Scenario: Adding a new /tx route

- **WHEN** a new page under `/tx` renders instruction cards
- **THEN** it inherits the dispatcher from `app/tx/layout.tsx` automatically
- **AND** it MUST NOT need its own `<InstructionParserProvider>` wrap

### Requirement: No input mutation

The dispatcher and every slice parser MUST NOT mutate the input `TransactionInstruction` or `ParsedInstruction`. `toKitInstruction` MUST return a fresh object. The Associated Token discriminator workaround MUST construct a local `Uint8Array` via `{ ...ix, data: effective }` rather than writing to `ix.data`.

> Enforcement. The binding guarantee is the runtime check — the "snapshot before/after" scenario below, plus per-slice mutation tests (e.g. the Associated Token "should not mutate the input instruction.data" test) — which asserts the input object graph is unchanged after a call. Static typing only partially helps: `KitInstruction.data` is intentionally typed `Uint8Array`, **not** `ReadonlyUint8Array`, because some kit parsers (e.g. lighthouse) require the mutable type (see `app/shared/lib/web3js-compat.ts`), so a read-only `data` is not viable as a guard. The `no-param-reassign` ESLint rule with `{ "props": true }` MAY be enabled for the slice files as an extra guardrail against `ix.data = …` reassignment, but it is not currently configured and would not catch in-place element writes (`ix.data[0] = …`) — which is precisely why the Associated Token workaround builds a fresh `Uint8Array` (`{ ...ix, data: effective }`) and the runtime snapshot test is the real backstop.

#### Scenario: Dispatch leaves input untouched

- **WHEN** a slice parser or the dispatcher processes an instruction
- **THEN** the input object graph MUST be unchanged after the call
- **AND** snapshot comparisons before and after MUST find no difference

### Requirement: Cross-pipeline equivalence

A contract test SHALL assert, for every program with both `fromTransaction` and `fromParsed`, that the two paths produce equivalent field values for the same logical instruction. The test lives at `app/tx/__tests__/instruction-parser-contract.test.ts` (the composition layer, so it may import feature slices without crossing the FSD entity→feature boundary) and MUST extend for every new slice that publishes both paths.

The assertion takes one of two shapes depending on whether the two paths share an output shape:

- **Same-validator parity** — when the byte path normalises into the RPC-info shape (System, SPL Token, the Token-2022 metadata/pointer/group extensions), both payloads are validated by the *same* superstruct and compared field-for-field.
- **Mapped parity** — when the byte path emits a structurally different shape (Associated Token's byte path returns `@solana-program/token` kit objects with a named `accounts` map, while the RPC path emits a flat `*Info` struct), the test maps between the two field namings (e.g. `accounts.payer` ↔ `source`) and asserts the addresses agree. This still guards account ordering and field mapping — the class of latent bug the migration fixed.

The only slice with no parity test is MPL Token Metadata, by necessity: the RPC never pre-parses it, so it has no `fromParsed` path to compare against.

> Caveat — known divergences. The two representations do not always carry the same information. The RPC `parsed.info` can differ from a local byte decode in cases such as multisig instructions (the RPC may surface resolved signer sets the wire bytes only reference by index) and any instruction whose RPC shape includes data the raw bytes do not. Where a field genuinely cannot agree across the two paths, the contract test SHALL assert equivalence only on the fields that *can* agree and MUST document the divergent field with a comment, rather than forcing both shapes into a single validator.

#### Scenario: System Transfer parity (same-validator)

- **WHEN** the same `SystemProgram.transfer(...)` is dispatched via `fromTransactionInstruction(rawIx)` and `fromParsedInstruction(rpcIx)`
- **THEN** both `parsed.info` payloads MUST satisfy `TransferInfo`
- **AND** the validated `source`, `destination`, and `lamports` MUST be equal across the two paths

#### Scenario: Associated Token createIdempotent parity (mapped)

- **WHEN** the same createIdempotent instruction is dispatched via both paths
- **THEN** the byte path's `accounts.{payer,ata,owner,mint}` MUST map to the RPC path's `{source,account,wallet,mint}`
- **AND** the mapped addresses MUST be equal across the two paths

### Requirement: Program identifiers

Routing is keyed on `programId` (base58), which MUST be the canonical on-chain program address. `programLabel` is a *different* identifier: it is the RPC `parsed.program` discriminator string (e.g. `'system'`, `'spl-token'`, `'spl-token-2022'`, `'spl-associated-token-account'`), used by `fromParsed` to guard against mismatched RPC input (`if (ix.program !== 'spl-token') return undefined`). `programLabel` is therefore **not** the human-readable display name in `app/utils/programs.ts` (`PROGRAM_INFO_BY_ID`) or returned by `getProgramName()` in `app/utils/tx.ts` — those are titles like `System Program` / `Token Program`, which the slice never sets.

`programLabel` MUST be typed against the `ParserProgramLabel` union from `@explorer/parsers`, not bare `string`, so a slice declaring an unlisted label fails to compile. Each RPC-pre-parsed slice MUST single-source its label: the client's `programLabel` and the parser's `fromParsed` guard (`if (ix.program !== <LABEL>)`) MUST reference one exported constant, so the declared label and the guarded value cannot drift. `ParserProgramLabel` is deliberately distinct from `PROGRAM_NAMES` (those are display titles like `'Token Program'`); for programs the RPC does not pre-parse it carries a stable synthetic label.

#### Scenario: Slice label is compile-checked and single-sourced

- **WHEN** a slice declares `programLabel`
- **THEN** the value MUST be a member of `ParserProgramLabel` (a non-member is a type error)
- **AND** for RPC-pre-parsed slices the same exported constant MUST back both the `programLabel` field and the `fromParsed` program guard

#### Scenario: Slice guards fromParsed on the RPC program field

- **WHEN** a slice declares `programLabel: '<rpc-program>'` and implements `fromParsed`
- **THEN** `fromParsed` MUST return `undefined` when `ix.program !== programLabel`
- **AND** `programId` (not `programLabel`) MUST be the base58 address the dispatcher routes on

### Requirement: Cards consume pre-parsed slice output

A `*DetailsCard` whose program has a registered slice parser MUST consume the dispatcher's already-parsed output rather than re-parsing the raw instruction. `MetaplexTokenMetadataDetailsCard` MUST take the `{ type, info }` payload of the dispatcher's `DispatchResult` as `parsed` on both surfaces, or `undefined` when the slice cannot decode the instruction, and MUST NOT parse the instruction data itself.

Cards whose program has **no** registered slice are unaffected by this change: `fromParsedInstruction` passes their input through unchanged and they continue to render exactly as before. This requirement governs only the cards whose program *does* have a slice; it does not require every card to gain a slice.

#### Scenario: Card with no registered slice is unchanged

- **WHEN** the dispatcher processes an instruction for a program with no registered slice
- **THEN** `fromParsedInstruction` MUST return the input unchanged and the existing `*DetailsCard` MUST render from it as it did before this change
- **AND** no new slice or `DispatchResult` prop is required for that card

#### Scenario: Both surfaces pass the dispatcher result to the MPL card

- **WHEN** the tx page or the inspector routes an MPL instruction to `MetaplexTokenMetadataDetailsCard`
- **THEN** the router MUST pass the payload of the `dispatcher.fromTransactionInstruction` result as `parsed`
- **AND** the card MUST NOT call `parseMetaplexTokenMetadataInstruction`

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

