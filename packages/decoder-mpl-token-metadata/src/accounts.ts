import {
    type Address,
    type Codec,
    getAddressCodec,
    getAddressEncoder,
    getArrayCodec,
    getBooleanCodec,
    getDiscriminatedUnionCodec,
    getEnumCodec,
    getProgramDerivedAddress,
    getStructCodec,
    getU8Codec,
    getU16Codec,
    getU64Codec,
    type Option,
} from '@solana/kit';

import { MPL_TOKEN_METADATA_PROGRAM_ADDRESS } from './program-ids';
import {
    type Collection,
    type CollectionDetails,
    type Creator,
    getCollectionCodec,
    getCollectionDetailsCodec,
    getCreatorCodec,
    getStringCodec,
    getTrailingOptionCodec,
    getUsesCodec,
    Key,
    TokenStandard,
    type Uses,
} from './types';

export type Metadata = {
    key: Key;
    updateAuthority: Address;
    mint: Address;
    name: string;
    symbol: string;
    uri: string;
    sellerFeeBasisPoints: number;
    creators: Option<Creator[]>;
    primarySaleHappened: boolean;
    isMutable: boolean;
    editionNonce: Option<number>;
    tokenStandard: Option<TokenStandard>;
    collection: Option<Collection>;
    uses: Option<Uses>;
    collectionDetails: Option<CollectionDetails>;
    programmableConfig: Option<ProgrammableConfig>;
};

type ProgrammableConfig = { __kind: 'V1'; ruleSet: Option<Address> };

export type MasterEdition = { key: Key; supply: bigint; maxSupply: Option<bigint> };

export type Edition = { key: Key; parent: Address; edition: bigint };

export function getMetadataCodec(): Codec<Metadata> {
    return getStructCodec([
        ['key', getEnumCodec(Key)],
        ['updateAuthority', getAddressCodec()],
        ['mint', getAddressCodec()],
        ['name', getStringCodec()],
        ['symbol', getStringCodec()],
        ['uri', getStringCodec()],
        ['sellerFeeBasisPoints', getU16Codec()],
        ['creators', getTrailingOptionCodec(getArrayCodec(getCreatorCodec()))],
        ['primarySaleHappened', getBooleanCodec()],
        ['isMutable', getBooleanCodec()],
        ['editionNonce', getTrailingOptionCodec(getU8Codec())],
        ['tokenStandard', getTrailingOptionCodec(getEnumCodec(TokenStandard))],
        ['collection', getTrailingOptionCodec(getCollectionCodec())],
        ['uses', getTrailingOptionCodec(getUsesCodec())],
        ['collectionDetails', getTrailingOptionCodec(getCollectionDetailsCodec())],
        ['programmableConfig', getTrailingOptionCodec(getProgrammableConfigCodec())],
    ]);
}

export function getMasterEditionCodec(): Codec<MasterEdition> {
    return getStructCodec([
        ['key', getEnumCodec(Key)],
        ['supply', getU64Codec()],
        ['maxSupply', getTrailingOptionCodec(getU64Codec())],
    ]);
}

export function getEditionCodec(): Codec<Edition> {
    return getStructCodec([
        ['key', getEnumCodec(Key)],
        ['parent', getAddressCodec()],
        ['edition', getU64Codec()],
    ]);
}

function getProgrammableConfigCodec(): Codec<ProgrammableConfig> {
    return getDiscriminatedUnionCodec([
        ['V1', getStructCodec([['ruleSet', getTrailingOptionCodec(getAddressCodec())]])],
    ]);
}

export async function getMetadataAddress(mint: Address): Promise<Address> {
    const [pda] = await getProgramDerivedAddress({
        programAddress: MPL_TOKEN_METADATA_PROGRAM_ADDRESS,
        seeds: [
            'metadata',
            getAddressEncoder().encode(MPL_TOKEN_METADATA_PROGRAM_ADDRESS),
            getAddressEncoder().encode(mint),
        ],
    });
    return pda;
}

export async function getMasterEditionAddress(mint: Address): Promise<Address> {
    const [pda] = await getProgramDerivedAddress({
        programAddress: MPL_TOKEN_METADATA_PROGRAM_ADDRESS,
        seeds: [
            'metadata',
            getAddressEncoder().encode(MPL_TOKEN_METADATA_PROGRAM_ADDRESS),
            getAddressEncoder().encode(mint),
            'edition',
        ],
    });
    return pda;
}
