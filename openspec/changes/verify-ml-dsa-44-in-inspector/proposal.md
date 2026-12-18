# Proposal: Verify ML-DSA-44 signatures in the inspector

## Context

- A v2 transaction ([SIMD-0759][simd-759]) can carry ML-DSA-44 signers. Each ML-DSA-44 entry holds a bump, a 1,312-byte public key and a 2,420-byte signature over the message bytes with version byte `0x82`.
- A validator accepts an ML-DSA-44 signer when the public key and the bump derive the signer's address off the Ed25519 curve, and the signature verifies. Any bump that gives an off-curve address is valid ([Typed signer addresses][simd-address]).
- The inspector Signatures card verifies Ed25519 only, through kit and WebCrypto.
- On edgenet, the ML-DSA-44 signatures of two transactions verify with `@noble/post-quantum` 0.7.1 over the `0x82` bytes and fail over a `0x81` copy. Their public keys and bumps derive the static signer addresses.
  - `2T8PcjxtR2PcANFiMuAHL85yPZFDPSRW2mLzQHbJt3Zdpgjym3WwSf2NwR9SwTybfWyFUsqoxxmMSD13BM8itANJ`, bump 255.
  - `2ZvC7YYdfdefUM1wYRuttNKFGNy9XuHhq86PAUZiBz5RTr5N9WKBWDyyLCVmuqNgnNBZViS9bWHgv7bcd6HjUiKG`, bump 252.

## Why

**Verify ML-DSA-44 in the browser with `@noble/post-quantum`, loaded with `import()` on the first ML-DSA-44 row.** It works in every browser, sends no request, and keeps the verifier out of First Load JS.

- Rejected: WebCrypto with a noble fallback. Chrome ships ML-DSA-44 in WebCrypto from 155 ([chromestatus][cr-feature]). Firefox has not enabled it ([bug 2105915][ff-2105915] is open). Safari support is unverified. Noble ships in every case, so WebCrypto adds a second implementation and saves one chunk on Chrome only.
- Rejected: a server route on Node `crypto`. It adds a public CPU endpoint, a body bound to enforce, and one round trip per inspected transaction. No inspector module calls an `/api/` route.

**Pin `@noble/post-quantum` 0.7.1.** The web3.js v2 prototype resolves 0.7.1 ([solana-web3.js#4135 lockfile][w3-4135]). 0.8.0 was published on 2026-12-08, so the `minimumReleaseAge` of 14 days in `pnpm-workspace.yaml` blocks it until 2026-12-22. 0.7.1 throws for a 1,311-byte public key and returns `false` for a 2,419-byte signature. A length guard in `verifyMlDsa44` returns `false` for both, so a wrong length never throws.

**Derive the signer address by hand.** kit 8.6.0 exports only `getProgramDerivedAddress`, which finds the canonical bump and so rejects a valid non-canonical bump. `deriveTypedSignerAddress` hashes the SIMD-0759 seeds for the given bump and checks the result with kit `isOffCurveAddress`.

**Put the address and the verifier in `@explorer/parsers`, and the loading in the app.**

- `@explorer/parsers/transaction` adds `deriveTypedSignerAddress`, next to the entry decoder that owns the entry layout and the scheme byte.
- The subpath `@explorer/parsers/ml-dsa-44` holds `verifyMlDsa44`. `@explorer/parsers/transaction` does not import it, so `@noble/post-quantum` reaches only the importers of that subpath.
- `ml-dsa-44/constants.ts` holds the ML-DSA-44 key and signature sizes and imports no noble code. The entry decoder imports the sizes from it, and `ml-dsa-44` imports nothing from `transaction`.
- `verifyTypedSignature` stays in `app/entities/transaction-data`, so `@explorer/parsers/transaction` does not depend on `@explorer/parsers/ml-dsa-44`. The app loads that subpath with `import()`.
- Rejected: all ML-DSA-44 code in the app. The app copy repeats the ML-DSA-44 sizes that the parsers decoder needs, and the root `package.json` needs `@noble/post-quantum`.

**Guard the import.** An ESLint `no-restricted-imports` entry stops a static import of `@explorer/parsers/ml-dsa-44` or `@noble/post-quantum` in `app/**`, except in `load-ml-dsa-44.ts`. A leak of the verifier chunk into First Load JS can stay below the 10 kB rounding step of `bench/BUILD.md`, so the CI build check alone can miss it.

## What Changes

- `@explorer/parsers` adds the dependency `@noble/post-quantum` 0.7.1 and the subpath `@explorer/parsers/ml-dsa-44` with `verifyMlDsa44`.
- `@explorer/parsers/transaction` adds `deriveTypedSignerAddress`.
- `app/entities/transaction-data` adds `verifyTypedSignature` and `MlDsa44LoadError`. `verifyTypedSignature` checks the signer address first and loads the ML-DSA-44 verifier only when the address matches.
- `eslint.config.mjs` restricts `@explorer/parsers/ml-dsa-44` and `@noble/post-quantum` imports in `app/**` to `load-ml-dsa-44.ts`.
- The inspector Signatures card shows the scheme of each v2 signer with the `SignatureSchemeBadge` of the transaction page, and verifies both schemes.

## Impact

- `@noble/post-quantum` has no independent audit. Three NIST ACVP vectors for ML-DSA-44 run in the `@explorer/parsers` suite: a valid signature and one with a modified commitment, both with an empty context, and a valid signature with a 243-byte context ([ACVP-Server at `c719d09`][acvp]).
- Users who open an ML-DSA-44 transaction load one more async chunk.
- SIMD-0759 can still change the scheme byte, the entry layout and the address seeds.

[simd-759]: https://github.com/blueshift-gg/solana-improvement-documents/blob/7df13d6ae491cfb137247ef514bab25ebcf2cbdf/proposals/0759-typed-transaction-signers.md
[simd-address]: https://github.com/blueshift-gg/solana-improvement-documents/blob/7df13d6ae491cfb137247ef514bab25ebcf2cbdf/proposals/0759-typed-transaction-signers.md#typed-signer-addresses
[cr-feature]: https://chromestatus.com/feature/5198951632470016
[ff-2105915]: https://bugzilla.mozilla.org/show_bug.cgi?id=2105915
[w3-4135]: https://github.com/solana-foundation/solana-web3.js/blob/6bc97da45e19e3f884b6bc97817b7ddab78c4565/pnpm-lock.yaml
[acvp]: https://github.com/usnistgov/ACVP-Server/tree/c719d09ba78c58c8a2083f0967c23fafb2e088bc/gen-val/json-files
