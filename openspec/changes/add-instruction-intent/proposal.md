# Proposal: Show instruction intents from sRFC 39 display metadata

## Context

- A program can publish sRFC 39 `display` metadata in its Codama IDL: a short intent label and a sentence template
  per instruction, for example `Transfer ${data.amount} from ${accounts.source} to ${accounts.destination}`. The
  `solana-program/system` and `solana-program/token` IDLs carry it.
- `@codama/dynamic-instructions` turns a parsed instruction and its IDL into that sentence. To scale an amount it
  can read accounts, for example a mint's `decimals`, and it calls the caller's `fetchAccount` for every read with
  no cache.

## Why

### Placement

- **Entity slice `entities/instruction-intent` (picked).** Intents serve instruction cards (`app/components`), the
  transaction summary (`features/transaction`), and the interactive IDL (`features/idl`). A feature cannot import
  another feature, so only an entity serves all three without boundary exemptions. It reads the IDL and the cluster
  through `@x` APIs.
- **Inside `entities/idl`.** No `@x` API needed, but the IDL slice would take on a second domain: display, account
  reads, and UI.
- **A feature slice.** Unreachable from `features/idl` and `features/transaction` without exemptions.

### Account reads

- **Two-level SWR (picked).** The accounts a display reads are planned without RPC (`getRequiredAccountsForDisplay`)
  and fetched in one `getMultipleAccounts` call, cached by the sorted address set (L1). The computation is cached by
  instruction content (L2). Identical instructions share L2, instructions that read the same accounts share L1, and
  the transaction summary reuses both entries from the cards. `fetchAccount` reads only the L1 map.
- **One SWR per instruction.** Shorter, but instructions that read the same mint fetch it again.
- **A Next API route.** Account data is live state, so a CDN cache would serve stale data, and custom clusters need
  a browser path anyway.

`getRequiredAccountsForDisplay` skips accounts inside arrays. An amount that depends on such an account renders
unscaled, and the SDK withholds the sentence.

### Instruction bytes

- **`RawTransaction.parsedTransaction` (picked).** `SummaryCard` fetches the base64 transaction on mount, so the
  bytes need no extra RPC call. `fetchRawTransaction` parses the response once with `fromRpcTransaction` for legacy,
  v0, and v1, and `getInstructionsFromRawTransaction` converts its top-level instructions to Kit form. The compute
  units in the Summary card and the intents then read one parse.
- **A second decode of the bytes.** web3.js `raw.transaction` for legacy and v0, Kit `decompileTransactionMessage`
  for v1. Two decoders of one instruction list can disagree on an account or a version, and the v1 branch needs its
  own error path.

Inner instructions come from the same response. `fetchRawTransaction` keeps `meta.loadedAddresses`, and
`getInnerInstructionsFromRawTransaction` resolves the compiled `meta.innerInstructions` against the static keys and
the loaded addresses. The cards come from the parsed response and the bytes from the raw one, so their positions can
disagree. The intent code compares the program of the raw instruction with the program of the card or the row before
the parse. A mismatch means that the positions disagree, not that the metadata lacks the instruction, so it reads
`failed` and not `no-instruction-intent`.

The intent takes the instruction from `InstructionSurface`, the data the Raw view shows: `node.ix` when the RPC did
not parse it, else the raw form in `RawInstructions`. The Raw view uses web3.js, so `readRawInstructions` and
`readRawInnerInstructions` convert the Kit instructions with `toLegacyInstruction`. A row of the transaction intents
list takes its instruction by the same rule, so a row and its card explain the same instruction.

### Eager check, lazy fetch

The IDL support check and the instruction parse run on render, so the Intent button is dashed before a click when
no intent exists. Both are synchronous, need no RPC call, and use only packages the app already ships.

The intent computation starts after the first open of Intent panel or of the transaction intents list. The `@codama/dynamic-instructions` is loaded through dynamic `import()`.

### Card state

`useInstructionIntent` resolves the card state with early returns over its own hook results: support, the bytes, the
existence check, the account read, the computation.

### UI wiring

The design puts the button in the card header and the intent row at the top of the card body. A per-card
`InstructionIntentProvider` holds the open state and the result, and two consumers read it. The router
`InstructionNodeCard` mounts the provider for every top-level and inner card, so each card reads its own provider.

## What Changes

- Entity `app/entities/instruction-intent`: the support check, the existence check, the intent computation, the
  ui components.
- Dependency `@codama/dynamic-instructions` 1.0.0.
- `entities/idl` and `entities/cluster` gain `@x/instruction-intent`. `useProgramIdls` returns the fetch `error`, and
  `isProgramMetadataSource` picks the Program Metadata IDL.
- `Button` gains a `dashed` variant. `abbreviateAddress` is exported from `AddressLink`.
- `entities/transaction-data` gains `getInstructionsFromRawTransaction`, which reads
  `RawTransaction.parsedTransaction`, `getInnerInstructionsFromRawTransaction`, `readRawInstructions`, and
  `readRawInnerInstructions`. `RawTransaction.meta` keeps `loadedAddresses`.
- `@explorer/parsers/compat` gains `toLegacyInstruction` and exports `toAccountRole`. `RawInstructions` gains the
  `failed` state and `innerInstructions`.
- `InstructionNodeCard` mounts a provider per top-level and per inner card. `BaseInstructionCard` places the button
  and the row.
- `entities/instruction-intent` gains the transaction intents list: `InstructionIntentList`,
  `BaseInstructionIntentList`, and `BaseInstructionIntentListItem`. The rows mount on the first open. A row whose
  intent failed or is unavailable names the program, and the instruction when the IDL names it. The card keeps the
  reason. A failed row and its card both show Retry when the failure has one.
- The list mounts in the transaction Summary card (`features/transaction`) and the Inspector Overview card
  (`components/inspector`).
- `useDecodedMessage` decodes the inspected message once for the Inspector Overview card and `InstructionsSection`.
  A lookup table that is not found or is not a table shows an error card, not a loading card.
- `entities/idl/@x/instruction-intent` exports `buildProgramIdlNames`, which names the program and the instruction of
  a row.

## Impact

- Intents show only for programs whose Program Metadata IDL carries templates. Other cards show the dashed button.
- First Load JS is unchanged on every route. The SDK (about 12 kB gzip) loads on the first Intent open or the first
  open of the transaction intents list.
- The Raw view shows the accounts and data of RPC-parsed inner instructions and of RPC-parsed instructions in v1
  transactions.
- The first open of the transaction intents list starts one `getMultipleAccounts` call per sorted address set that
  the intents of the rows need, per cluster and RPC URL. Rows and cards with the same set share one call. A row with
  no intent template or no required account reads nothing.
- Accepted risk: account data is read when the page is viewed, not at the transaction's slot.
- Accepted risk: a program can publish broken metadata. A throw from the parse, the account plan, or the
  computation is caught and shown as the `malformed-metadata` reason.
