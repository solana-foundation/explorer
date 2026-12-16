import {
    type Address,
    type Codec,
    getAddressCodec,
    getArrayCodec,
    getBooleanCodec,
    getConstantCodec,
    getDiscriminatedUnionCodec,
    getEnumCodec,
    getHiddenPrefixCodec,
    getStructCodec,
    getTupleCodec,
    getU8Codec,
    getU16Codec,
    getU64Codec,
    getUnitCodec,
    type Option,
} from '@solana/kit';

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
    TokenStandard,
    type Uses,
} from './types';

type DataV2 = {
    name: string;
    symbol: string;
    uri: string;
    sellerFeeBasisPoints: number;
    creators: Option<Creator[]>;
    collection: Option<Collection>;
    uses: Option<Uses>;
};

type PrintSupply = { __kind: 'Zero' } | { __kind: 'Limited'; fields: readonly [bigint] } | { __kind: 'Unlimited' };

type CreateMetadataAccountV3InstructionData = {
    data: DataV2;
    isMutable: boolean;
    collectionDetails: Option<CollectionDetails>;
};

type CreateMasterEditionV3InstructionData = { maxSupply: Option<bigint> };

type CreateV1InstructionData = {
    name: string;
    symbol: string;
    uri: string;
    sellerFeeBasisPoints: number;
    creators: Option<Creator[]>;
    primarySaleHappened: boolean;
    isMutable: boolean;
    tokenStandard: TokenStandard;
    collection: Option<Collection>;
    uses: Option<Uses>;
    collectionDetails: Option<CollectionDetails>;
    ruleSet: Option<Address>;
    decimals: Option<number>;
    printSupply: Option<PrintSupply>;
};

type MintNewEditionFromMasterEditionViaTokenInstructionData = {
    mintNewEditionFromMasterEditionViaTokenArgs: { edition: bigint };
};

type UpdateMetadataAccountV2InstructionData = {
    data: Option<DataV2>;
    newUpdateAuthority: Option<Address>;
    primarySaleHappened: Option<boolean>;
    isMutable: Option<boolean>;
};

export function getCreateMetadataAccountV3InstructionDataCodec(): Codec<CreateMetadataAccountV3InstructionData> {
    return getHiddenPrefixCodec(
        getStructCodec([
            ['data', getDataV2Codec()],
            ['isMutable', getBooleanCodec()],
            ['collectionDetails', getTrailingOptionCodec(getCollectionDetailsCodec())],
        ]),
        [getConstantCodec(Uint8Array.of(33))],
    );
}

export function getCreateMasterEditionV3InstructionDataCodec(): Codec<CreateMasterEditionV3InstructionData> {
    return getHiddenPrefixCodec(getStructCodec([['maxSupply', getTrailingOptionCodec(getU64Codec())]]), [
        getConstantCodec(Uint8Array.of(17)),
    ]);
}

export function getCreateV1InstructionDataCodec(): Codec<CreateV1InstructionData> {
    return getHiddenPrefixCodec(
        getStructCodec([
            ['name', getStringCodec()],
            ['symbol', getStringCodec()],
            ['uri', getStringCodec()],
            ['sellerFeeBasisPoints', getU16Codec()],
            ['creators', getTrailingOptionCodec(getArrayCodec(getCreatorCodec()))],
            ['primarySaleHappened', getBooleanCodec()],
            ['isMutable', getBooleanCodec()],
            ['tokenStandard', getEnumCodec(TokenStandard)],
            ['collection', getTrailingOptionCodec(getCollectionCodec())],
            ['uses', getTrailingOptionCodec(getUsesCodec())],
            ['collectionDetails', getTrailingOptionCodec(getCollectionDetailsCodec())],
            ['ruleSet', getTrailingOptionCodec(getAddressCodec())],
            ['decimals', getTrailingOptionCodec(getU8Codec())],
            ['printSupply', getTrailingOptionCodec(getPrintSupplyCodec())],
        ]),
        [getConstantCodec(Uint8Array.of(42, 0))],
    );
}

export function getMintNewEditionFromMasterEditionViaTokenInstructionDataCodec(): Codec<MintNewEditionFromMasterEditionViaTokenInstructionData> {
    return getHiddenPrefixCodec(
        getStructCodec([['mintNewEditionFromMasterEditionViaTokenArgs', getStructCodec([['edition', getU64Codec()]])]]),
        [getConstantCodec(Uint8Array.of(11))],
    );
}

export function getUpdateMetadataAccountV2InstructionDataCodec(): Codec<UpdateMetadataAccountV2InstructionData> {
    return getHiddenPrefixCodec(
        getStructCodec([
            ['data', getTrailingOptionCodec(getDataV2Codec())],
            ['newUpdateAuthority', getTrailingOptionCodec(getAddressCodec())],
            ['primarySaleHappened', getTrailingOptionCodec(getBooleanCodec())],
            ['isMutable', getTrailingOptionCodec(getBooleanCodec())],
        ]),
        [getConstantCodec(Uint8Array.of(15))],
    );
}

function getPrintSupplyCodec(): Codec<PrintSupply> {
    return getDiscriminatedUnionCodec([
        ['Zero', getUnitCodec()],
        ['Limited', getStructCodec([['fields', getTupleCodec([getU64Codec()])]])],
        ['Unlimited', getUnitCodec()],
    ]);
}

function getDataV2Codec(): Codec<DataV2> {
    return getStructCodec([
        ['name', getStringCodec()],
        ['symbol', getStringCodec()],
        ['uri', getStringCodec()],
        ['sellerFeeBasisPoints', getU16Codec()],
        ['creators', getTrailingOptionCodec(getArrayCodec(getCreatorCodec()))],
        ['collection', getTrailingOptionCodec(getCollectionCodec())],
        ['uses', getTrailingOptionCodec(getUsesCodec())],
    ]);
}
