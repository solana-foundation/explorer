// Inspector-owned vocabularies (value-first): the runtime constants are the source; types derive from them.
import {
    ADDRESS_LOOKUP_TABLE_PROGRAM_LABEL,
    BPF_UPGRADEABLE_LOADER_PROGRAM_LABEL,
    CONFIG_PROGRAM_LABEL,
    NONCE_PROGRAM_LABEL,
    SPL_TOKEN_PROGRAM_LABEL,
    SPL_TOKEN_2022_PROGRAM_LABEL,
    STAKE_PROGRAM_LABEL,
    SYSVAR_PROGRAM_LABEL,
    VOTE_PROGRAM_LABEL,
} from '@explorer/parsers';

// A malformed identifier is the error side of decodeIdentifierKind's Result — not a kind.
export const ACCOUNT_IDENTIFIER_KIND = 'account';
export const TRANSACTION_IDENTIFIER_KIND = 'transaction';
export const IDENTIFIER_KINDS: readonly [typeof ACCOUNT_IDENTIFIER_KIND, typeof TRANSACTION_IDENTIFIER_KIND] = [
    ACCOUNT_IDENTIFIER_KIND,
    TRANSACTION_IDENTIFIER_KIND,
];
export type IdentifierKind = (typeof IDENTIFIER_KINDS)[number];

export const ACCOUNT_TOKEN_SUBTYPE = 'account';
export const MINT_TOKEN_SUBTYPE = 'mint';
export const MULTISIG_TOKEN_SUBTYPE = 'multisig';
export const TOKEN_SUBTYPES: readonly [
    typeof ACCOUNT_TOKEN_SUBTYPE,
    typeof MINT_TOKEN_SUBTYPE,
    typeof MULTISIG_TOKEN_SUBTYPE,
] = [ACCOUNT_TOKEN_SUBTYPE, MINT_TOKEN_SUBTYPE, MULTISIG_TOKEN_SUBTYPE];
export type TokenSubtype = (typeof TOKEN_SUBTYPES)[number];

// Subtypes mirror the PMP program's own AccountDiscriminator — a closed set of three, not an open seed space.
export const EMPTY_PROGRAM_METADATA_SUBTYPE = 'empty';
export const BUFFER_PROGRAM_METADATA_SUBTYPE = 'buffer';
export const METADATA_PROGRAM_METADATA_SUBTYPE = 'metadata';
export const PROGRAM_METADATA_SUBTYPES: readonly [
    typeof EMPTY_PROGRAM_METADATA_SUBTYPE,
    typeof BUFFER_PROGRAM_METADATA_SUBTYPE,
    typeof METADATA_PROGRAM_METADATA_SUBTYPE,
] = [EMPTY_PROGRAM_METADATA_SUBTYPE, BUFFER_PROGRAM_METADATA_SUBTYPE, METADATA_PROGRAM_METADATA_SUBTYPE];
export type ProgramMetadataSubtype = (typeof PROGRAM_METADATA_SUBTYPES)[number];

// RPC-shared kinds — each kind IS its RPC label by construction (value aliases mirroring AccountEntityKind's Exclude derivation).
export const ADDRESS_LOOKUP_TABLE_KIND: typeof ADDRESS_LOOKUP_TABLE_PROGRAM_LABEL = ADDRESS_LOOKUP_TABLE_PROGRAM_LABEL;
export const BPF_UPGRADEABLE_LOADER_KIND: typeof BPF_UPGRADEABLE_LOADER_PROGRAM_LABEL =
    BPF_UPGRADEABLE_LOADER_PROGRAM_LABEL;
export const CONFIG_KIND: typeof CONFIG_PROGRAM_LABEL = CONFIG_PROGRAM_LABEL;
export const NONCE_KIND: typeof NONCE_PROGRAM_LABEL = NONCE_PROGRAM_LABEL;
export const STAKE_KIND: typeof STAKE_PROGRAM_LABEL = STAKE_PROGRAM_LABEL;
export const SYSVAR_KIND: typeof SYSVAR_PROGRAM_LABEL = SYSVAR_PROGRAM_LABEL;
export const VOTE_KIND: typeof VOTE_PROGRAM_LABEL = VOTE_PROGRAM_LABEL;

// Composite token kinds — token program label × subtype, derived from the same specimens.
export const SPL_TOKEN_ACCOUNT_KIND: `${typeof SPL_TOKEN_PROGRAM_LABEL}:${typeof ACCOUNT_TOKEN_SUBTYPE}` = `${SPL_TOKEN_PROGRAM_LABEL}:${ACCOUNT_TOKEN_SUBTYPE}`;
export const SPL_TOKEN_MINT_KIND: `${typeof SPL_TOKEN_PROGRAM_LABEL}:${typeof MINT_TOKEN_SUBTYPE}` = `${SPL_TOKEN_PROGRAM_LABEL}:${MINT_TOKEN_SUBTYPE}`;
export const SPL_TOKEN_MULTISIG_KIND: `${typeof SPL_TOKEN_PROGRAM_LABEL}:${typeof MULTISIG_TOKEN_SUBTYPE}` = `${SPL_TOKEN_PROGRAM_LABEL}:${MULTISIG_TOKEN_SUBTYPE}`;
export const SPL_TOKEN_2022_ACCOUNT_KIND: `${typeof SPL_TOKEN_2022_PROGRAM_LABEL}:${typeof ACCOUNT_TOKEN_SUBTYPE}` = `${SPL_TOKEN_2022_PROGRAM_LABEL}:${ACCOUNT_TOKEN_SUBTYPE}`;
export const SPL_TOKEN_2022_MINT_KIND: `${typeof SPL_TOKEN_2022_PROGRAM_LABEL}:${typeof MINT_TOKEN_SUBTYPE}` = `${SPL_TOKEN_2022_PROGRAM_LABEL}:${MINT_TOKEN_SUBTYPE}`;
export const SPL_TOKEN_2022_MULTISIG_KIND: `${typeof SPL_TOKEN_2022_PROGRAM_LABEL}:${typeof MULTISIG_TOKEN_SUBTYPE}` = `${SPL_TOKEN_2022_PROGRAM_LABEL}:${MULTISIG_TOKEN_SUBTYPE}`;

// PMP accounts are never jsonParsed, so the label has no @explorer/parsers counterpart to alias.
export const PROGRAM_METADATA_LABEL = 'program-metadata';
export const PROGRAM_METADATA_EMPTY_KIND: `${typeof PROGRAM_METADATA_LABEL}:${typeof EMPTY_PROGRAM_METADATA_SUBTYPE}` = `${PROGRAM_METADATA_LABEL}:${EMPTY_PROGRAM_METADATA_SUBTYPE}`;
export const PROGRAM_METADATA_BUFFER_KIND: `${typeof PROGRAM_METADATA_LABEL}:${typeof BUFFER_PROGRAM_METADATA_SUBTYPE}` = `${PROGRAM_METADATA_LABEL}:${BUFFER_PROGRAM_METADATA_SUBTYPE}`;
export const PROGRAM_METADATA_METADATA_KIND: `${typeof PROGRAM_METADATA_LABEL}:${typeof METADATA_PROGRAM_METADATA_SUBTYPE}` = `${PROGRAM_METADATA_LABEL}:${METADATA_PROGRAM_METADATA_SUBTYPE}`;

// Inspector-invented account kinds (no RPC counterpart) — the RPC-shared members derive from @explorer/parsers in types.ts.
export const BPF_LOADER_2_KIND = 'bpf-loader-2';
export const BPF_LOADER_KIND = 'bpf-loader';
export const COMPRESSED_NFT_KIND = 'compressed-nft';
export const FEATURE_KIND = 'feature';
export const LOADER_V4_KIND = 'loader-v4';
export const NATIVE_PROGRAM_KIND = 'native-program';
export const NFTOKEN_KIND = 'nftoken';
export const SOLANA_ATTESTATION_SERVICE_KIND = 'solana-attestation-service';
export const UNKNOWN_KIND = 'unknown';
