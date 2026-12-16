import { getEditionSummary, type NftCollection, type NftHeaderModel } from '@components/account/nft-header/model';
import { NftHeaderLayout } from '@components/account/nft-header/NftHeaderVariants';
import { useNftCollection } from '@components/account/nft-header/use-nft-collection';
import type { NFTData } from '@providers/accounts';
import { isSome } from '@solana/kit';

export function MetaplexNFTHeader({ nftData }: { nftData: NFTData }) {
    const collection = useVerifiedCollection(nftData);
    return <NftHeaderLayout model={metaplexNftHeaderModel(nftData, collection)} />;
}

export function metaplexNftHeaderModel(nftData: NFTData, collection?: NftCollection): NftHeaderModel {
    const { metadata } = nftData;
    const creators = isSome(metadata.creators) ? metadata.creators.value : null;
    return {
        collection,
        compressed: false,
        creators,
        edition: getEditionSummary(nftData.editionInfo),
        image: nftData.json?.image,
        mutable: metadata.isMutable,
        name: metadata.name || 'Unnamed NFT',
        primarySaleHappened: metadata.primarySaleHappened,
        symbol: metadata.symbol || undefined,
        typeLabel: 'Metaplex NFT',
    };
}

// Verified only once the mint account loads, as in the header this replaces.
function useVerifiedCollection(nftData: NFTData): NftCollection | undefined {
    const collectionOpt = nftData.metadata.collection;
    const collection = collectionOpt && isSome(collectionOpt) ? collectionOpt.value : null;
    const address = collection?.key.toString();
    const { loaded, name } = useNftCollection(address);
    return address && collection?.verified && loaded ? { address, name } : undefined;
}
