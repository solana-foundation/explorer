import {
    addCodecSizePrefix,
    type Address,
    type Codec,
    combineCodec,
    createDecoder,
    getAddressCodec,
    getArrayCodec,
    getBooleanCodec,
    getDiscriminatedUnionCodec,
    getEnumCodec,
    getOptionDecoder,
    getOptionEncoder,
    getStructCodec,
    getU8Codec,
    getU32Codec,
    getU64Codec,
    getUtf8Codec,
    none,
    type Option,
    type OptionOrNullable,
} from '@solana/kit';

export enum Key {
    Uninitialized,
    EditionV1,
    MasterEditionV1,
    ReservationListV1,
    MetadataV1,
    ReservationListV2,
    MasterEditionV2,
    EditionMarker,
    UseAuthorityRecord,
    CollectionAuthorityRecord,
    TokenOwnedEscrow,
    TokenRecord,
    MetadataDelegate,
    EditionMarkerV2,
    HolderDelegate,
}

export enum TokenStandard {
    NonFungible,
    FungibleAsset,
    Fungible,
    NonFungibleEdition,
    ProgrammableNonFungible,
    ProgrammableNonFungibleEdition,
}

enum UseMethod {
    Burn,
    Multiple,
    Single,
}

export type Creator = { address: Address; verified: boolean; share: number };

export type Collection = { verified: boolean; key: Address };

export type Uses = { useMethod: UseMethod; remaining: bigint; total: bigint };

export type CollectionDetails = { __kind: 'V1'; size: bigint } | { __kind: 'V2'; padding: number[] };

export function getStringCodec(): Codec<string> {
    return addCodecSizePrefix(getUtf8Codec(), getU32Codec());
}

export function getTrailingOptionCodec<TFrom, TTo extends TFrom>(
    item: Codec<TFrom, TTo>,
): Codec<OptionOrNullable<TFrom>, Option<TTo>> {
    const decoder = getOptionDecoder(item);
    return combineCodec(
        getOptionEncoder(item),
        createDecoder({
            read: (bytes, offset) => (offset >= bytes.length ? [none(), offset] : decoder.read(bytes, offset)),
            ...(decoder.maxSize === undefined ? {} : { maxSize: decoder.maxSize }),
        }),
    );
}

export function getCreatorCodec(): Codec<Creator> {
    return getStructCodec([
        ['address', getAddressCodec()],
        ['verified', getBooleanCodec()],
        ['share', getU8Codec()],
    ]);
}

export function getCollectionCodec(): Codec<Collection> {
    return getStructCodec([
        ['verified', getBooleanCodec()],
        ['key', getAddressCodec()],
    ]);
}

export function getUsesCodec(): Codec<Uses> {
    return getStructCodec([
        ['useMethod', getEnumCodec(UseMethod)],
        ['remaining', getU64Codec()],
        ['total', getU64Codec()],
    ]);
}

export function getCollectionDetailsCodec(): Codec<CollectionDetails> {
    return getDiscriminatedUnionCodec([
        ['V1', getStructCodec([['size', getU64Codec()]])],
        ['V2', getStructCodec([['padding', getArrayCodec(getU8Codec(), { size: 8 })]])],
    ]);
}
