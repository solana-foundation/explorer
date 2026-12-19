# Proposal: Read v2 transactions

## Context

- The PQ community cluster edgenet (`https://edgenet.solana.com`) accepts v2 transactions: [SIMD-0759][simd-759] typed signers, where each signer signs with Ed25519 or ML-DSA-44.
- A v2 transaction is a [SIMD-0385][simd-385] v1 message with version byte `0x82`, followed by one scheme-prefixed signature entry per signer. An ML-DSA-44 entry is 3,734 bytes.
- Edgenet most likely runs [anza-xyz/agave-block-production#131][abp-131]. The `enable_tx_v2` feature that PR declares (`TxV2Dev111111111111111111111111111111111111`) is active on edgenet since slot 0.
- `@solana/kit` 8.6.0 and `@solana/web3.js` 1.99.0 decode up to version 1. The kit repository has no v2 pull request or issue. The only v2 client code is a private, unpublished package for web3.js v3 ([solana-web3.js#4135][w3-4135]).

## Why

**Decode v2 in `@explorer/parsers`.** A v2 message has the v1 layout, so kit decodes a copy with byte 0 set to `0x81`. The transaction ID and signature checks use the original `0x82` bytes.

- Rejected: wait for kit. SIMD-0759 has status Idea, and kit has no v2 work to wait for.
- Rejected: use the web3.js prototype. It is private, unpublished, and built on the web3.js v3 classes.

**Name a v2 transaction by its hex transaction ID.** The transaction ID is `BLAKE3("solana-tx-message-v1" || message)`, written as 64 lowercase hex chars by the reference `to_hex`. The PR #131 RPC at [head 4a6dd2f][abp-131-head] returns the hex ID from `sendTransaction` and `getSignaturesForAddress`. Its lookups accept the hex ID and the base58 [index key][txid]: the ID, then 32 bytes of `0xff`. Its `getBlock` with `transactionDetails=signatures` still returns the index key.

**Send the base58 index key to the RPC.** Every RPC build that serves v2 accepts the index key. `toRpcTransactionKey` converts a hex ID to the index key before every lookup.

- Rejected: link by the base58 index key. History rows and search would then show a second name for the hex ID the RPC returns.
- [#763][disc-763] leaves the ID open: SHA-256 against BLAKE3, hex against base58 with a `tx_` prefix, 32 against 64 bytes. One module, `transaction-id.ts`, owns the hash and its text form, so a format change stays inside it.

**Keep each signer's scheme in `TypedSignature`.** Ed25519 stays a base58 `Signature`, the form links and the inspector read. ML-DSA-44 keeps `bump`, `mlDsaPublicKey` and `signature` as bytes, with the field names of the web3.js prototype.

- Rejected: bytes for both schemes. Every consumer would encode Ed25519 itself.
- Rejected: base58 for both schemes. An ML-DSA-44 entry becomes about 5,099 chars, and its key still needs decoding before use.

**Apply the v1 rules to v2.** SIMD-0759 counts each typed signature as one signature for fees and gives v2 the v1 size limit. PR #131 applies the v1 signature, account and size limits to v2 in `runtime-transaction/src/transaction_limits.rs`. The Blueshift reference reads a v2 config with the v1 `from_v1_config`.

**Show an error card for v2 in the inspector.** The inspector decodes through kit and web3.js, which reject `0x82`. Inspector v2 decoding and ML-DSA-44 verification are a separate change, because verification needs a crypto dependency Explorer does not have.

## What Changes

- `@explorer/parsers/transaction` reads v2 from `json`, `jsonParsed` and wire responses. It exports `TypedSignature`, `TransactionIndexKey`, `isTransactionIndexKey`, `toTransactionIndexKey`, `getTransactionIndexKey`, `decodeWireTransaction`, `toV1MessageBytes` and `MAX_PARSED_TRANSACTION_VERSION`.
- Every RPC call that fetches a transaction, in the app and in the MCP `entity-inspector`, requests `maxSupportedTransactionVersion` up to `MAX_PARSED_TRANSACTION_VERSION`.
- The transaction, block, history, search and OG routes accept a v2 key. `isTransactionIndexKey` replaces `isSignatureValid`.
- The block table, address history, and search link a v2 transaction by its hex ID.
- The transaction page shows the hex ID of a v2 transaction in a "Transaction ID" row in place of the "Signature" row.
- The inspector shows "The inspector does not support v2 transactions yet" for a v2 transaction.
- `packages/parsers` declares `@noble/hashes` for BLAKE3, at the version the root already pins.

## Impact

- Tested against edgenet only. The parser's index keys match the RPC for Ed25519-only, ML-DSA-44-only and mixed v2 transactions.
- SIMD-0759 can still change the wire format, the signer address derivation and the limits.
- The v2 size limit is kit's `V1_TRANSACTION_SIZE_LIMIT`. With [SIMD-0742][simd-742] active, PR #131 allows 8,192 bytes. Whether edgenet runs SIMD-0742 is unverified.
- On a cluster without v2, a hex ID reaches the RPC as a base58 key. Mainnet answers that key with `null`, not an error.

[simd-759]: https://github.com/solana-foundation/solana-improvement-documents/blob/74c50984158b8fd7271cd4af95e274aa9b0e96e7/proposals/0759-typed-transaction-signers.md
[simd-385]: https://github.com/solana-foundation/solana-improvement-documents/blob/57104715aeb8cccb499fe70890acb5722bf25614/proposals/0385-transaction-v1.md
[simd-742]: https://github.com/solana-foundation/solana-improvement-documents/blob/57104715aeb8cccb499fe70890acb5722bf25614/proposals/0742-increase-txv1-size-limit.md
[abp-131]: https://github.com/anza-xyz/agave-block-production/pull/131/commits/bbe0a4abaeda3e1f81b6cc1b9ae751cdb5343e9b
[abp-131-head]: https://github.com/anza-xyz/agave-block-production/pull/131/commits/4a6dd2f873daba301e5e67733742a0cde7295a42
[txid]: https://github.com/blueshift-gg/solana-sdk/blob/8259feca70875eac170ece593df7e24d16926744/transaction/src/txid.rs
[disc-763]: https://github.com/solana-foundation/solana-improvement-documents/discussions/763
[w3-4135]: https://github.com/solana-foundation/solana-web3.js/blob/6bc97da45e19e3f884b6bc97817b7ddab78c4565/packages/web3.js-transaction-v2/README.md
