# Proposal: Decode Token Metadata with in-repo kit codecs instead of `@metaplex-foundation/*`

## Context

Explorer reads the Metaplex Token Metadata program (`metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s`) in three places:

- the NFT header and the Metadata tab of a mint, through `fetchNftData` in `app/entities/nft`
- the names and logos of unlisted tokens, through `getTokenInfosFromMetaplex` in `app/entities/token-info`
- the instruction card, through `parseMetaplexTokenMetadataInstruction` in `app/features/mpl-token-metadata`. The parser names 40 instruction types and decodes the data of 5 of them

All three used `@metaplex-foundation/mpl-token-metadata` 3.4.0 on umi 0.9.2 (`umi`, `umi-bundle-defaults`, `umi-web3js-adapters`). Explorer read 3 account layouts, 5 instruction-data layouts and 2 PDAs from it. The umi bundle also carries an RPC client, a transaction factory, serializers and a web3.js adapter. The client chunk that held umi measured 571 KB minified and 81 KB gzip. That chunk loaded on 28 of the 38 routes that have a size in `bench/BUILD.md`. The 25 `/address/[address]` routes reach `fetchNftData` through the accounts provider. The 3 transaction routes (`/tx/[signature]`, `/tx/[signature]/inspect`, `/tx/inspector`) reach `parseMetaplexTokenMetadataInstruction`.

Kit-migration task HOO-1196 names `@metaplex-foundation/mpl-token-metadata-kit` as the replacement.

## Why

The deployed program fixes the layouts that Explorer reads. Each layout is one `getStructCodec` from `@solana/kit`, and Explorer already depends on `@solana/kit` 8.6.0. A workspace package removes 4 dependencies and 19 lockfile packages, and adds no dependency.

A differential check against mpl-token-metadata 3.4.0 pins correctness. Before the dependencies were removed, both decoded the same bytes:

- 79 Metadata and 80 MasterEditionV2 mainnet accounts
- 12 mainnet instructions: 8 `createMetadataAccountV3`, 2 `createV1`, 2 `updateMetadataAccountV2`
- 4 inputs of 3 layouts, encoded with umi: Edition, `createMasterEditionV3` with and without a max supply, `mintNewEditionFromMasterEditionViaToken`
- the Metadata and MasterEdition PDAs of 6 mints

All 187 results matched. A swap of two boolean fields in the Metadata codec gave 79 mismatches, so the check detects a layout error.

Three umi behaviors affect the codecs:

- umi decodes an option as None when the bytes end before it. Some accounts, and instruction data such as `updateMetadataAccountV2` with only its discriminator, end before their trailing options. The kit `getOptionDecoder` throws on empty bytes, so every option in the package uses `getTrailingOptionCodec`.
- umi `string()` removes every NUL from a fixed-width name or symbol. The kit UTF-8 decoder also removes every NUL, so the package uses the kit decoder. `trimNullPadding` and `removeEmptyChars` never changed a value. Both are deleted.
- umi decodes an option with any nonzero tag as Some. The kit option decoder reads only tag 1 as Some. The valid tags are 0 and 1, so the package keeps the kit rule. For `createMasterEditionV3` data with tag 2 and a max supply of 100, umi gives 100 and the package gives None.

Alternatives considered:

- **Add `@metaplex-foundation/mpl-token-metadata-kit`** (0.0.3). Rejected: it declares `@solana/kit` `^6.5.0` as a dependency, and Explorer is on 8.6.0. It adds a second kit tree, or a `pnpm.overrides` pin across two kit majors. It is a full client for a program of which Explorer reads 8 layouts.
- **Keep umi and load it on demand.** Rejected: it keeps 4 dependencies, a second RPC client and a web3.js adapter, and it does not move the code to kit.

## What Changes

- Adds the workspace package `packages/decoder-mpl-token-metadata`. It exports the Metadata, MasterEdition and Edition codecs, the codecs of 5 instruction-data layouts, `getMetadataAddress`, `getMasterEditionAddress`, `Key` and `TokenStandard`. `MPL_TOKEN_METADATA_PROGRAM_ADDRESS` is on `@explorer/decoder-mpl-token-metadata/program-ids`. Each instruction-data codec contains its discriminator bytes, so a caller does not pass them.
- `fetchNftData(rpc, mint, deps)` takes a kit `Rpc<GetAccountInfoApi>` and the mint `Address`. `getEditionInfo(rpc, metadata)` takes the same rpc and the decoded `Metadata`. The accounts provider passes the `rpc` it already holds. `app/entities/nft/lib/umi.ts` and the `@x/token-info` slice of the nft entity are deleted.
- `NFTData.metadata` holds the decoded account fields, without the umi `publicKey` and `header` envelope.
- `getTokenInfosFromMetaplex` reads each 100-key batch with `fetchEncodedAccounts` and decodes inside the per-batch `try`. An account that does not decode fails its batch, and the other batches keep their mints, as with `safeFetchAllMetadata`.
- The instruction parser decodes with the package codecs. Each of the 5 instructions with decoded data has one typed `decodeData`, so the `raw as ...` casts are gone. The parser output is unchanged for instruction data with valid discriminators and option tags.
- `isSome`, `unwrapOption`, `unwrapOptionRecursively`, `some` and `none` come from `@solana/kit`.
- Removes `@metaplex-foundation/mpl-token-metadata`, `@metaplex-foundation/umi`, `@metaplex-foundation/umi-bundle-defaults` and `@metaplex-foundation/umi-web3js-adapters` from `package.json`.

## Impact

- **Bundle:** First Load JS drops by 60 to 70 kB gzip on each of the 28 routes that loaded umi. `/address/[address]` goes from 790 kB to 720 kB, and `/tx/[signature]` goes from 880 kB to 810 kB ([`bench/BUILD.md`](../../../bench/BUILD.md)).
- **Dependencies:** 4 direct dependencies and 19 lockfile packages are removed. The workspace resolves one `@solana/kit` version.
- **Behavior:** decoded values match mpl-token-metadata 3.4.0 for the 187 checked inputs. An option tag other than 0 or 1 decodes as None, and umi decoded any nonzero tag as Some. `createV1` data with a second byte other than 0 does not decode, and umi decoded it. The metadata reads retry HTTP 429 through `withBackoff`, as the umi RPC client did. The metadata reads use commitment `confirmed`. umi sent no commitment, so the server default `finalized` applied. The Metadata tab JSON does not show `publicKey` and `header`.
- **Not addressed:** `@metaplex-foundation/beet` stays in the client bundle through `@sqds/multisig`. The parser still returns web3.js `PublicKey` values for the account keys.
- **Risk:** a layout error in the package. The differential check found none, and the package specs decode mainnet bytes of the Metadata, MasterEdition and `updateMetadataAccountV2` layouts. The specs of the other layouts decode bytes encoded with umi.
