## ADDED Requirements

### Requirement: Token Metadata layouts SHALL be decoded in-repo against kit codecs

The system SHALL decode Token Metadata accounts and instruction data with the codecs of `packages/decoder-mpl-token-metadata`, and SHALL NOT depend on `@metaplex-foundation/mpl-token-metadata` or umi. A decoded name, symbol or URI SHALL NOT contain a NUL character.

#### Scenario: Decoding a mainnet Metadata account

- **WHEN** the package decodes the mainnet Metadata account bytes of the `USDC_METADATA` fixture
- **THEN** the result SHALL have name `USD Coin`, symbol `USDC`, `isMutable` true and `editionNonce` Some(252)

#### Scenario: A name padded with NUL bytes

- **WHEN** the name of a Metadata account is stored as a fixed-width string padded with NUL bytes
- **THEN** the decoded name SHALL end at the last non-NUL character

### Requirement: An option absent from the end of the bytes SHALL decode as None

When the account data or the instruction data ends before an option field, and no required field follows that option, the system SHALL decode the option as None and SHALL NOT throw.

#### Scenario: Account data that ends before its trailing options

- **WHEN** a Metadata account ends after its `isMutable` field
- **THEN** `editionNonce`, `tokenStandard`, `collection`, `uses`, `collectionDetails` and `programmableConfig` SHALL decode as None

#### Scenario: Instruction data with only its discriminator

- **WHEN** `updateMetadataAccountV2` instruction data holds only its discriminator byte
- **THEN** `data`, `newUpdateAuthority`, `primarySaleHappened` and `isMutable` SHALL decode as None

### Requirement: An option tag other than 0 or 1 SHALL decode as None

The system SHALL decode an option field as Some only when its tag byte is 1.

#### Scenario: Instruction data with an option tag of 2

- **WHEN** the package decodes the `createMasterEditionV3` instruction data `[17, 2, 100, 0, 0, 0, 0, 0, 0, 0]`
- **THEN** `maxSupply` SHALL decode as None
