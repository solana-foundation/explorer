import {
    getCreateMasterEditionV3InstructionDataCodec,
    getCreateMetadataAccountV3InstructionDataCodec,
    getCreateV1InstructionDataCodec,
    getMintNewEditionFromMasterEditionViaTokenInstructionDataCodec,
    getUpdateMetadataAccountV2InstructionDataCodec,
    TokenStandard,
} from '@explorer/decoder-mpl-token-metadata';
import { unwrapOption } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';

import { Logger } from '@/app/shared/lib/logger';
import type { KitInstruction } from '@/app/shared/lib/web3js-compat';

export type MetaplexInstructionType =
    | 'burnEditionNft'
    | 'burnNft'
    | 'burnV1'
    | 'createMasterEditionV3'
    | 'createMetadataAccountV3'
    | 'createV1'
    | 'delegateCollectionV1'
    | 'delegateDataV1'
    | 'delegateLockedTransferV1'
    | 'delegateSaleV1'
    | 'delegateStakingV1'
    | 'delegateStandardV1'
    | 'delegateTransferV1'
    | 'delegateUtilityV1'
    | 'lockV1'
    | 'mintNewEditionFromMasterEditionViaToken'
    | 'mintV1'
    | 'printV1'
    | 'printV2'
    | 'revokeCollectionV1'
    | 'revokeDataV1'
    | 'revokeLockedTransferV1'
    | 'revokeSaleV1'
    | 'revokeStakingV1'
    | 'revokeStandardV1'
    | 'revokeTransferV1'
    | 'revokeUtilityV1'
    | 'setAndVerifyCollection'
    | 'setAndVerifySizedCollectionItem'
    | 'signMetadata'
    | 'transferV1'
    | 'unlockV1'
    | 'unverifyCollection'
    | 'unverifySizedCollectionItem'
    | 'updateMetadataAccountV2'
    | 'updatePrimarySaleHappenedViaToken'
    | 'updateV1'
    | 'useV1'
    | 'verifyCollection'
    | 'verifySizedCollectionItem';

type InstructionDef = {
    name: MetaplexInstructionType;
    /** Account names by key index. Empty string skips an unnamed position. */
    accounts: readonly string[];
    decodeData?: (data: Uint8Array) => Record<string, unknown>;
};

type Entry = InstructionDef | { sub: Record<number, InstructionDef> };

function tokenStandardToString(standard: TokenStandard): string {
    switch (standard) {
        case TokenStandard.NonFungible:
            return 'Non-Fungible';
        case TokenStandard.FungibleAsset:
            return 'Fungible Asset';
        case TokenStandard.Fungible:
            return 'Fungible';
        case TokenStandard.NonFungibleEdition:
            return 'Non-Fungible Edition';
        case TokenStandard.ProgrammableNonFungible:
            return 'Programmable Non-Fungible';
        case TokenStandard.ProgrammableNonFungibleEdition:
            return 'Programmable Non-Fungible Edition';
        default:
            return String(standard);
    }
}

// prettier-ignore
const DELEGATE_AND_REVOKE_ACCOUNTS = ['delegateRecord', 'delegate', 'metadata', 'masterEdition', 'tokenRecord', 'mint', 'token', 'authority', 'payer', '', '', '', '', 'authorizationRules'];

// prettier-ignore
const PRINT_V1_ACCOUNTS = ['editionMetadata', 'edition', 'editionMint', 'editionTokenAccountOwner', 'editionTokenAccount', 'editionMintAuthority', 'editionTokenRecord', 'masterEdition', 'editionMarkerPda', 'payer', 'masterTokenAccountOwner', 'masterTokenAccount', 'masterMetadata', 'updateAuthority', '', '', '', ''];

const PRINT_V2_ACCOUNTS = [...PRINT_V1_ACCOUNTS, 'holderDelegateRecord', 'delegate'];

const INSTRUCTIONS: Record<number, Entry> = {
    11: {
        // prettier-ignore
        accounts: ['', 'newEdition', 'masterEdition', 'newMint', '', 'newMintAuthority', '', 'tokenAccountOwner', '', 'newUpdateAuthority', 'originalMetadata'],

        decodeData: data => {
            const { mintNewEditionFromMasterEditionViaTokenArgs } =
                getMintNewEditionFromMasterEditionViaTokenInstructionDataCodec().decode(data);
            return { edition: Number(mintNewEditionFromMasterEditionViaTokenArgs.edition) };
        },
        name: 'mintNewEditionFromMasterEditionViaToken',
    },
    15: {
        accounts: ['metadata', 'updateAuthority'],
        decodeData: bytes => {
            const { data, isMutable, newUpdateAuthority, primarySaleHappened } =
                getUpdateMetadataAccountV2InstructionDataCodec().decode(bytes);
            const dataV2 = unwrapOption(data);
            const newUpdateAuthorityKey = unwrapOption(newUpdateAuthority);
            return {
                isMutable: unwrapOption(isMutable),
                name: dataV2?.name ?? undefined,
                newUpdateAuthority: newUpdateAuthorityKey ? new PublicKey(newUpdateAuthorityKey) : undefined,
                primarySaleHappened: unwrapOption(primarySaleHappened),
                symbol: dataV2?.symbol ?? undefined,
                uri: dataV2?.uri ?? undefined,
            };
        },
        name: 'updateMetadataAccountV2',
    },
    17: {
        accounts: ['edition', 'mint', 'updateAuthority', 'mintAuthority', 'payer', 'metadata'],
        decodeData: data => {
            const { maxSupply } = getCreateMasterEditionV3InstructionDataCodec().decode(data);
            const maxSupplyRaw = unwrapOption(maxSupply);
            return { maxSupply: maxSupplyRaw !== null ? Number(maxSupplyRaw) : undefined };
        },
        name: 'createMasterEditionV3',
    },
    25: {
        accounts: [
            'metadata',
            'payer',
            'updateAuthority',
            'collectionAuthority',
            'collection',
            'collectionMasterEditionAccount',
        ],
        name: 'setAndVerifyCollection',
    },
    26: {
        accounts: [
            'metadata',
            'payer',
            'updateAuthority',
            'collectionAuthority',
            'collection',
            'collectionMasterEditionAccount',
        ],
        name: 'verifyCollection',
    },
    27: {
        accounts: [
            'metadata',
            'updateAuthority',
            'collectionAuthority',
            'collectionMint',
            'collectionMetadata',
            'collectionMasterEditionAccount',
        ],
        name: 'unverifyCollection',
    },
    29: {
        accounts: ['metadata', 'owner', 'mint', 'tokenAccount', 'masterEditionAccount', 'collectionMetadata'],
        name: 'burnNft',
    },
    30: {
        accounts: [
            'metadata',
            'payer',
            'updateAuthority',
            'collectionAuthority',
            'collection',
            'collectionMasterEditionAccount',
            'collectionMint',
        ],
        name: 'verifySizedCollectionItem',
    },
    31: {
        accounts: [
            'metadata',
            'payer',
            'updateAuthority',
            'collectionAuthority',
            'collectionMint',
            'collectionMasterEditionAccount',
            'collectionMetadata',
        ],
        name: 'unverifySizedCollectionItem',
    },
    32: {
        accounts: [
            'metadata',
            'payer',
            'updateAuthority',
            'collectionAuthority',
            'collection',
            'collectionMasterEditionAccount',
            'collectionMint',
        ],
        name: 'setAndVerifySizedCollectionItem',
    },
    33: {
        accounts: ['metadata', 'mint', 'mintAuthority', 'payer', 'updateAuthority'],
        decodeData: bytes => {
            const { data, isMutable } = getCreateMetadataAccountV3InstructionDataCodec().decode(bytes);
            return {
                isMutable,
                name: data.name,
                sellerFeeBasisPoints: data.sellerFeeBasisPoints,
                symbol: data.symbol,
                uri: data.uri,
            };
        },
        name: 'createMetadataAccountV3',
    },
    37: {
        accounts: [
            'metadata',
            'owner',
            'mint',
            'printEdition',
            'masterEditionMint',
            'masterTokenAccount',
            'masterEdition',
            'editionMarker',
        ],
        name: 'burnEditionNft',
    },
    4: {
        accounts: ['metadata', 'owner', 'tokenAccount'],
        name: 'updatePrimarySaleHappenedViaToken',
    },
    41: {
        // prettier-ignore
        accounts: ['metadata', 'authority', 'token', 'mint', '', '', '', '', '', 'masterEdition'],

        name: 'burnV1',
    },
    42: {
        accounts: ['metadata', 'masterEdition', 'mint', 'authority', 'payer', 'updateAuthority'],
        decodeData: data => {
            const { isMutable, name, sellerFeeBasisPoints, symbol, tokenStandard, uri } =
                getCreateV1InstructionDataCodec().decode(data);
            return {
                isMutable,
                name,
                sellerFeeBasisPoints,
                symbol,
                tokenStandard: tokenStandardToString(tokenStandard),
                uri,
            };
        },
        name: 'createV1',
    },
    43: {
        accounts: ['mint', 'metadata', 'token', 'masterEdition', 'authority', 'payer', 'tokenOwner'],
        name: 'mintV1',
    },
    44: {
        sub: {
            0: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'delegateCollectionV1' },
            1: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'delegateSaleV1' },
            2: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'delegateTransferV1' },
            3: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'delegateDataV1' },
            4: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'delegateUtilityV1' },
            5: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'delegateStakingV1' },
            6: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'delegateStandardV1' },
            7: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'delegateLockedTransferV1' },
        },
    },
    45: {
        sub: {
            0: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'revokeCollectionV1' },
            1: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'revokeSaleV1' },
            2: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'revokeTransferV1' },
            3: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'revokeDataV1' },
            4: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'revokeUtilityV1' },
            5: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'revokeStakingV1' },
            6: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'revokeStandardV1' },
            7: { accounts: DELEGATE_AND_REVOKE_ACCOUNTS, name: 'revokeLockedTransferV1' },
        },
    },
    46: {
        accounts: ['authority', 'mint', 'token', 'metadata', 'tokenOwner'],
        name: 'lockV1',
    },
    47: {
        accounts: ['authority', 'mint', 'token', 'metadata', 'tokenOwner'],
        name: 'unlockV1',
    },
    49: {
        accounts: [
            'mint',
            'sourceToken',
            'authority',
            'destinationToken',
            'destinationOwner',
            'metadata',
            '',
            'sourceOwner',
        ],
        name: 'transferV1',
    },
    50: {
        accounts: ['authority', 'metadata', 'mint', 'masterEdition'],
        name: 'updateV1',
    },
    51: {
        accounts: ['authority', 'mint', 'token', 'metadata'],
        name: 'useV1',
    },
    55: {
        sub: {
            0: { accounts: PRINT_V1_ACCOUNTS, name: 'printV1' },
            1: { accounts: PRINT_V2_ACCOUNTS, name: 'printV2' },
        },
    },
    7: {
        accounts: ['metadata', 'creator'],
        name: 'signMetadata',
    },
};

function lookupDef(data: Uint8Array): InstructionDef | undefined {
    if (data[0] === undefined) return undefined;
    const entry = INSTRUCTIONS[data[0]];
    if (!entry) return undefined;
    if ('sub' in entry) {
        if (data[1] === undefined) return undefined;
        return entry.sub[data[1]];
    }
    return entry;
}

export function identifyInstructionType(data: Uint8Array): MetaplexInstructionType | undefined {
    return lookupDef(data)?.name;
}

function buildInfo(def: InstructionDef, instruction: KitInstruction): Record<string, unknown> {
    const info: Record<string, unknown> = Object.fromEntries(
        def.accounts.flatMap((name, i): [string, PublicKey][] => {
            const account = instruction.accounts.at(i);
            return name && account ? [[name, new PublicKey(account.address)]] : [];
        }),
    );
    if (def.decodeData) Object.assign(info, def.decodeData(instruction.data));
    return info;
}

export function parseMetaplexTokenMetadataInstruction(
    instruction: KitInstruction,
): { type: MetaplexInstructionType; info: Record<string, unknown> } | undefined {
    const def = lookupDef(instruction.data);
    if (!def) return undefined;

    try {
        return { info: buildInfo(def, instruction), type: def.name };
    } catch (e) {
        // Even if data decoding fails, returning the type name is still useful
        Logger.warn('[mpl-token-metadata] Failed to decode instruction data', { error: e, type: def.name });
        return { info: {}, type: def.name };
    }
}
