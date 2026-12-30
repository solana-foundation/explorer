# transaction-data

Fetches a transaction and answers two questions per instruction: **what is it called**, and **what
program owns it**.

Naming is the part worth reading before you change anything here. It runs in three stages, and every
surface runs all three.

## The flow

```
STAGE 1 — sync, no I/O                                        per instruction
─────────────────────────────────────────────────────────────────────────────
  ParsedInstruction ─────┐
                         ├──→ resolveInstructionNames ──┐
  PartiallyDecoded ──────┘                              │
                                                        ├──→ InstructionNames
  compiled bytes ────────────→ resolveNamesFromData ────┘    { name         }
       (simulation, history rows)                            { programName  }
  Cluster ─→ both call programLabel → programName            { nameLookup? }

STAGE 2 — async, the ONLY I/O in the pipeline                    per transaction, one batch
─────────────────────────────────────────────────────────────────────────────
  rows still carrying a nameLookup ──→ their programIds
        ├──→ useProgramIdlNames (client, one SWR entry) ──→ { idlNames: Map<programId, ProgramIdlNames>, settled }
        └──→ getIdlNames        (server, the OG image)  ──→ Map<programId, ProgramIdlNames>

STAGE 3 — sync, no I/O                                        per instruction
─────────────────────────────────────────────────────────────────────────────
  (InstructionNames, Map, Cluster) ──→ applyNameSources · applyNameSourcesToSummaries
                                    └─→ NAME_SOURCES, first hit wins
```

In stage 3, `programLabelOrIdlName` keeps the label that `programLabel` gives a program on the cluster, and
takes the IDL name only for a program with no label there.

`name` and `programName` are required keys holding `string | undefined`, not optional keys — see the
comment on `ResolvedNames` in `lib/types.ts` for why that distinction is load-bearing. Only `nameLookup`
is optional, and its presence is invariant 3 below.

Stages 2 and 3 are wrapped together by the hooks the barrel exports, so a consumer writes one line:

| Surface | Stage 1 | Stages 2 + 3 |
| --- | --- | --- |
| account-page transaction history | `getInstructionSummaries` | `useResolvedSummaryNames` |
| CU profiling chart, Logs card and Summary card Outcome row on the transaction page | `toNamedInstruction` | `useTransactionInstructionNames` |
| instruction simulation | `toNamedInstruction` | `useResolvedInstructionNames` |
| transaction-share OG image | `getInstructionSummaries` | `getIdlNames` + `applyNameSourcesToSummaries` |
| model input of the transaction explanation, for an instruction that did not decode | `resolveNamesFromData` | the IDLs that the entity inspector fetched + `applyNameSources` |

Those five are the only consumers. For a `TransactionWithMeta`, `getInstructionSummaries` calls
`resolveInstructionNames` per instruction and adds the sentinels. For the instructions of a `ParsedTransaction`
decoded from wire bytes, it does the same with `resolveNamesFromData`, so every history-row name comes from a
name source. The CU chart, the Logs card, and the Outcome row call `useTransactionInstructionNames`, which runs
`toNamedInstruction` on each instruction, so they keep the `undefined` and show their own fallback.

The Outcome row of a failed transaction reads one more IDL, with its own `useProgramIdlNames` call: the IDL of the
program that the logs report as failed. That fetch names the error and not an instruction, so it is not a stage of
this pipeline. The failed program can be one that a top-level instruction called, or one that another name source
already names, and stage 2 fetches neither.

The OG image and the transaction explanation run **server side**. Every other consumer reaches stages 2 and 3
through a hook, which a route handler cannot call, so the OG image runs both itself: stage 2 through `getIdlNames`
(`features/transaction-share/api/get-idl-names.ts`), which batches the `idl` entity's server-side
`resolveProgramIdlNames` over the programs still carrying a `nameLookup`, and stage 3 through
`applyNameSourcesToSummaries` as usual. Invariant 1 still holds: the fetch is stage 2, outside `lib/`,
exactly as it is for every other consumer.

Two things the OG image does differently, both because it renders one image rather than a live page. It
resolves only the programs in the rows the image draws, since rows past `MAX_INSTRUCTION_ROWS` collapse
into "and N more". And a resolution that still fails after the entity's retry costs that program its name
rather than failing the request - an unfurl with byte-level names beats no image at all - so the image is
never worse than the empty-map render this consumer started out with.

The `/tx/[signature]` instruction cards do **not** use this pipeline. They render through
`app/features/transaction/ui/InstructionsSection.tsx` and the `instruction-parser` dispatcher, which
decodes arguments and accounts rather than resolving a display name.

## Invariants

Break one of these and something downstream misreads a transaction. They are what the tests in
`lib/__tests__` and `model/__tests__` exist to hold.

1. **Naming never fetches.** Stages 1 and 3 are pure functions. All I/O is in stage 2, hoisted to one
   hook per surface, so one SWR entry serves a whole transaction. Everything in `lib/` is hook-free; the
   IDL map arrives as an argument. In this entity, `model/` is the only segment that calls `useProgramIdlNames`.
2. **Naming never throws.** `identifyInstruction` turns every generated-client throw into `undefined`.
   Callers render with no error boundary, so failing to name an instruction must never take down a page.
3. **`nameLookup` present ⇒ the row is still unnamed.** Set when nothing named the row, dropped the
   moment something does. `keptLookup` is the single owner of that rule, for every row shape, and it
   keys the decision on what the sources returned — never on whether the name string changed, since a
   summary row already carries the sentinel `Unknown Instruction`.
   One direction only: an RPC-parsed instruction that is neither a typed instruction nor a memo is
   unnamed *without* a lookup, because it carries no raw data to hand on — see the last branch of
   `resolveInstructionNames`. So `!nameLookup` never means "this row has a name".
4. **A name source returns `undefined` for "not mine", never a guess.** Program gate first, discriminator
   second. Every source has the shape `(lookup, idlNames) => string | undefined`.
5. **Row count and order survive every stage.** Consumers pair the rows with the log
   invocations in order, so a dropped row gives a later row no logs or another instruction's. Three places change the row
   count, and none can shift an index. Both summary builders filter Compute Budget out. That is safe because
   summary rows are never paired with logs at all, not because of where they run. `resolveRows` drops
   *every* row on an out-of-range `programIdIndex` rather than leaving a gap. The two surfaces that do
   pair rows with logs never filter.
6. **Only bytes 0–15 name an instruction** (`MAX_DISCRIMINATOR_BYTES`). Nothing downstream sees the
   argument payload.
7. **One instruction has one wording everywhere.** `rpcTypeOverrides` in `program-client-name.ts` makes
   the generated-client name match the RPC's `parsed.type`, and `native-program-name.ts` stores the RPC's
   `parsed.type` per tag, so a simulated or history-row instruction reads the same as a fetched one.

## Adding a name source

Add one entry to `NAME_SOURCES` in `lib/name-sources.ts`. Nothing else changes — the stages, the hooks,
and every consumer already route through it.

Order in the list is precedence, first hit wins. Put a source ahead of the IDL when its wording should
beat an IDL's; put the highest-traffic programs early so the common case short-circuits.

A source that needs no fetch reads straight from `lookup`. Only the IDL source reads `idlNames`, which is
why an empty map still names most instructions. An empty map means "no IDL" only once the `settled` flag of
`useProgramIdlNames` is true; until then the fetch can still fill it.

## Why not use the IDL for everything?

The IDL **is** the default. It is the last entry in `NAME_SOURCES` and the catch-all for every program
that reaches the fetch — Jupiter, marginfi and the rest all resolve that way, and a new program needs no
code here at all.

Two things are held back from it. The built-in sources below are one. The other is `NON_ANCHOR_PROGRAMS`
(`entities/idl/api/config.ts`), which `useProgramIdlNames` and its server-side counterpart
`resolveProgramIdlNames` both filter out of the fetch entirely: those programs never reach the IDL source
whether or not a built-in source names them. That set is why the ✅ rows in the table below are not
programs we *chose* not to read an IDL for. The fetch refuses them structurally. It also covers builtins
with no built-in source at all (Config, Secp256k1, the loaders other than BPF Loader 2 and the
upgradeable one), which stay unnamed by design rather than by omission.

The built-in sources are a short list of exceptions, kept for three reasons.

**1. Most of them have no IDL to switch to.** A snapshot, not a property of the code — a PMP IDL is an
on-chain account and can appear the day after this was checked. Re-check with
`curl '/api/idl-latest?programAddress=<id>&cluster=<cluster>'`. Checked against mainnet, 2026-08-19:

| Source | IDL |
| --- | --- |
| `compute-budget-name` | ✅ pmp, 5 ix |
| `program-client-name` → System / Token / Stake / ATA | ✅ pmp |
| `program-client-name` → **Token-2022** | ❌ none |
| `program-client-name` → Address Lookup Table | not checked; the fetch refuses it (`NON_ANCHOR_PROGRAMS`) |
| `native-program-name` → Vote, BPF Loader 2, upgradeable BPF loader | not checked; the fetch refuses them (`NON_ANCHOR_PROGRAMS`) |
| **Ed25519** | ❌ none on mainnet, devnet or testnet (checked 2026-12-07) |
| **ZK ElGamal**, **Lighthouse**, **Mango**, **Serum** | ❌ none |
| **Pyth** | ❌ none on mainnet, devnet or testnet (checked 2026-09-01) |
| **Token Swap** | ❌ none (program frozen; names come from a leading u8 tag) |
| **Wormhole** | ❌ none (program frozen; names come from a leading u8 tag) |

Four could not use an IDL even if one existed, because none of them has a discriminator to match on.
Serum reads a u32 instruction code after a 1-byte version prefix, and Pyth a u32 instruction index after
a u32 version. `memo-name` reads nothing at all — a memo's entire instruction data is its UTF-8 text, so
the program id is the whole lookup. The Ed25519 source reads only the length of the data. The
Ed25519 program has one instruction, and its data starts with a signature count.

**2. The IDL wording would split one instruction across two surfaces.** The System IDL names its transfer
`transferSol`; the RPC's `parsed.type` calls it `transfer`. A fetched transaction is named from
`parsed.type` at stage 1 and never consults an IDL, so switching stage 3 to IDL wording would make the
same instruction read `Transfer` on the tx page and `Transfer Sol` in the simulator — invariant 7. That
is what the `rpcTypeOverrides` map in `program-client-name.ts` exists to prevent. Token carries no
overrides because its *generated-client enum names* already match `parsed.type` for every instruction.
Token-2022's extension instructions carry overrides, because the RPC names each one after its extension.
Neither program's naming ever consults an IDL.

**3. Cluster coverage.** A PMP IDL is an on-chain account, so it exists per cluster. As of 2026-08-19 the
Compute Budget IDL account is present on mainnet and devnet, **absent on testnet**, and unreachable on
custom/localhost —
`useProgramIdlNames` returns an empty `idlNames` map there, having no client-side fallback (unlike `useProgramIdls`).
A discriminator lookup works on every cluster.

### Not reasons

Both of these look convincing and are wrong; they were argued and discarded, so do not rebuild them:

- **"An IDL fetch costs a round trip."** It does not, in the steady state. `/api/idl-latest` returns
  `public, max-age=1800, s-maxage=1800, stale-while-revalidate=60`, so it is a CDN and browser-cache hit,
  and Compute Budget would be the hottest key in the app.
- **"An IDL name arrives late and the row flashes."** Async naming is already the norm here — every
  IDL-named program behaves that way, `Instruction #N` is a deliberate positional placeholder, and the CU
  card sits below the fold. A flash is not a defect.

## Two row shapes

`InstructionNames` leaves an unresolved name `undefined`, so a consumer can render its own fallback — the
CU chart builds one from the instruction's position, and picks a different one per surface: its legend
shows every row at once, so an unnamed row reads `#4 Unknown Instruction` and keeps the shape of the rows
around it, while its tooltip shows one row alone, where `Instruction #4` identifies which.
`InstructionSummary` substitutes `Unknown Instruction` / `Unknown Program` instead, so a summary row never
needs one.

Within the pipeline, `toSummary` is the only place those sentinels are introduced. Everything
upstream of it returns `undefined`.

## Everything else

`api/` fetches raw and parsed transactions. `lib/adapt-parsed-transaction.ts`, `lib/encoding.ts`,
`lib/merge-transaction-map.ts`, `lib/resolve-inner-instructions.ts` (with the
`lib/compiled-to-transaction-instruction.ts` it decompiles through), `lib/trusted-inner-instructions.ts` and
`lib/row-addresses.ts` are unrelated to naming and stand on their own. `lib/row-addresses.ts` lists the
accounts a message references, without repeats. The caller resolves the address lookup tables and passes
them in, so the function fetches nothing. `model/types.ts` holds the transaction types the barrel re-exports.
