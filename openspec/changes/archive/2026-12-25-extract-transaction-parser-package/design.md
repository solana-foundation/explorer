# Design: `@explorer/parsers/transaction`

The package provides one set of functions that work on any transaction, legacy, v0 or v1. It keeps the version
differences inside. Callers pass a transaction and get the result, without needing to know tx version.

## The ParsedTransaction and versions union

Knows what an RPC returns, declared structurally. Makes no RPC calls, carries no web3.js or cluster config.

```ts
type TransactionBase<TInstruction extends TransactionInstruction> = {
    accounts: readonly TransactionAccount[];
    instructions: readonly TInstruction[];
    numSignerAccounts: number;
    lifetimeSpecifier: string;
    signatures: readonly (TypedSignature | undefined)[];
};

export type ParsedTransaction<TInstruction extends TransactionInstruction = TransactionInstruction> =
    | (TransactionBase<TInstruction> & { version: 'legacy' })
    | (TransactionBase<TInstruction> & {
          version: 0;
          addressTableLookups?: readonly AddressTableLookup[];
          unmatchedLookupTableAddresses?: readonly Address[];
          unmatchedLookupTableIndexes?: readonly AddressTableLookup[];
      })
    | (TransactionBase<TInstruction> & { version: 1; config: TransactionConfig })
    | (TransactionBase<TInstruction> & { version: 2; config: TransactionConfig; transactionId?: TransactionId });
```

- Accounts and instructions sit in the base.
- `TInstruction` defaults to the full `TransactionInstruction` union. `fromCompiledMessage` and `fromMessageBytes`
  return `ParsedTransaction<RawInstruction>`, because a compiled message has no RPC-parsed instructions.
  `fromRpcTransaction` does the same for wire and `json` responses through an overload, and keeps the full union
  for `jsonParsed`. Callers of the narrow results need no `isRpcParsedInstruction` check.
- `addressTableLookups` and both `unmatchedLookupTable*` fields sit on the v0 arm alone.
- v1 removed lookup tables and legacy tx never had them.
- `addressTableLookups` is optional: `undefined` means the response did not report the tables, `[]` means
  there are none.
- `unmatchedLookupTableAddresses` lists loaded addresses missing from every listed lookup table. Absent when
  the encoding omits them.
- `unmatchedLookupTableIndexes` lists lookup table indexes that no loaded address fills. Absent when the
  encoding omits the tables. The two fields are the two sides of one positional match.
- `config` sits on the v1 and v2 arms and is required, because every v1 and v2 message carries a config mask.
  A mask that declares no limits reads as `{}`. Agave sends `transactionConfig` on every v1 RPC message too.
- `TransactionConfig` repeats kit's `V1TransactionConfig` field for field, under a name the union can use on
  any version.

The union does not carry `meta`. Balances, inner instructions, consumed compute units and the fee are
execution results.

## Constructing ParsedTransaction from rpc/message/bytes

This codebase has two inputs: a decoded message, and an RPC response. Both produce the same value and neither
takes a version.

- `fromCompiledMessage` takes a decoded message. The version comes off the message.
- `fromMessageBytes` decodes, then delegates. It rejects trailing bytes, so a wire transaction cannot pass as a
  message.
- `fromRpcTransaction` is one entry point for every encoding. `base64` and `base58` go through
  `decodeWireTransaction`, which reads the message with kit's `getCompiledTransactionMessageDecoder`, then a
  canonical round trip on `messageBytes` and a check of the reported version against the encoded one. `json`
  carries the compiled header. `jsonParsed` carries neither, and sends accounts with their roles already resolved.

`RpcTransactionResponse` and the three encoding shapes are declared structurally, not derived from kit's
overloaded `GetTransactionApi`. `fromRpcTransaction` throws `UnsupportedTransactionVersionError` on an unknown
version, whether the response reports it or the wire bytes encode it.

- `json` and `jsonParsed` also throw on a `null` or missing version, because the message cannot say what it is.
- `base64` and `base58` carry the version in the bytes. A missing version defers to the bytes, and a reported
  one must match them.

`lookupTableAddress` is optional because only `json` and `base64` name the table an address came from, while
`jsonParsed` reports that it came from one but not which.

### What happens to the MCP normalizer

`normalizeTransactionProbe` does two jobs. Only the first one moves.

| Job | Where it goes |
| --- | --- |
| Static keys, header checks, version normalisation, account resolution, instruction index checks, blockhash | `fromRpcTransaction` |
| Slot, block time, fee, consumed CUs, log messages, confirmation status, error shape, status arm | stays in the normalizer |

The second half is payload work: signature statuses, `SafeNumeric` coercion, the status arm. None of it
differs by version, so it stays and runs on the result of `fromRpcTransaction`.

The MCP normalizer passes a missing version as `legacy` and reports `null`, which keeps the master payload for
that response.

The package resolves accounts with one internal `resolveAccounts(params)` that branches on `version`. Its
helper `resolveStaticAccounts(staticKeys, header)` classifies the static keys.

A v0 response that reads lookup tables but has no `meta.loadedAddresses` throws `MissingLoadedAddressesError`.
The deleted `resolveV0Accounts` used only the static keys and logged a warning. It failed with a generic
`INTERNAL_ERROR` when an instruction used a loaded account, and returned a payload without the loaded accounts
otherwise. The MCP maps the error to `INTERNAL_ERROR`, because the RPC response is incomplete.
`CURRENTLY_UNSUPPORTED` would be wrong: v0 with lookup tables is supported.

A v1 `json` or `jsonParsed` response without `transactionConfig` throws `MissingTransactionConfigError`. Agave
sends the field on every v1 message, and decoding reads a missing one as a config that declares no limits, so a
limit the RPC dropped would show as the runtime default. The MCP maps the error to `INTERNAL_ERROR`.

## Usage

| Consumer | Encoding | File | Entry point |
| --- | --- | --- | --- |
| MCP | `json` | `packages/entity-inspector/src/transactions/normalizer.ts` | `fromRpcTransaction` |
| Transaction detail page | `base64` | `app/entities/transaction-data/api/fetch-raw-transaction.ts` | `fromRpcTransaction` |
| Block page | `base64` | `app/entities/block-data/api/fetch-block.ts` | `fromRpcTransaction` |
| Inspector | pasted message bytes | `app/components/inspector/` | `fromCompiledMessage`, `fromMessageBytes` |

- **MCP.** `build-payload.ts` still maps the result into the wire shapes (`program_id`, base58 `data`,
  `inner_instructions`) that the byte-identical rule pins.
- **Transaction detail page.** Parses the base64 response the download button and the inspector already fetch, the same encoding as the block page.
- **Inspector.** The one caller that starts from bytes rather than a response. A v0 message that loads accounts
  from lookup tables needs them resolved first. `parseMessageWithLookupTables` reads the table addresses from the
  message `decodeCompiledMessage` returns, fetches the tables, then passes `loadedAddresses` to
  `fromCompiledMessage`. Without `loadedAddresses`, parsing throws. The overview reads v1 limits through
  `fromMessageBytes`, since v1 has no tables.

## Reading the TransactionConfig

`readTransactionConfig` decodes the config with kit's `decompileTransactionConfig`, in
[`config.ts`](../../../../packages/parsers/src/transaction/config.ts).

- `decompileTransactionConfig` accepts unknown mask bits and extra values. `readTransactionConfig` re-encodes the
  result with `getTransactionConfigMask` and `getTransactionConfigValues` and rejects a mismatch.
- A mask that declares more values than the message holds also throws `InvalidTransactionConfigError`, without
  the field name.

The RPC sends the same four limits under different names, and marks them nullable rather than optional. One
adapter, `fromRpcTransactionConfig`, covers that.

## Compute budget

The compute unit reserve schedule is chain knowledge. It is a table of feature gate activation epochs per
cluster, plus per-program reserves quoted from Agave. It moves from `app/entities/compute-unit/lib/` to
[`@explorer/parsers/programs/compute-budget`](../../../../packages/parsers/src/programs/compute-budget/index.ts).

`getRequestedComputeUnits` replaces both estimators and `extractComputeUnitsFromInstruction`. Each caller switches once its entity carries a `ParsedTransaction`, then the estimators are deleted.

`source` keeps the requested CU number origins:

- v1 with `config.computeUnitLimit` - `declared`.
- legacy/v0 with `SetComputeUnitLimit` ix - `declared`.
- v1 with no `config.computeUnitLimit` - `fallback` (to 0).
- legacy/v0 with no limit instruction - `calculated`.

Two signature changes come with this:
The web3.js `PublicKey` and `ComputeBudgetProgram` parameters become a kit `Address`.
The app's `Cluster` enum from `@utils/cluster` becomes `ScheduleCluster`, mapped once at the app boundary.

### Priority fee

`resolvePriorityFeeLamports` returns the total a v1 message declares, or derives it from the RPC fee for legacy and v0. Lamport amounts are `bigint`.

## Decisions

- **`app/shared/lib/v1-message-bridge.ts` is deleted.** Its version-neutral parts move to the package:
  `isV1MessageBytes`, the size constants, the config reader. web3.js 1.99.0 reads v1 through `MessageV1`, so the
  inspector cards keep their web3.js views without the shim, and the simulation encodes the unsigned wire
  transaction with kit. Keeping the shim until the inspector is kit-native was rejected: it duplicates a decoder
  that web3.js ships.
