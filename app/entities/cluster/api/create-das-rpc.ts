import {
    createDefaultRpcTransport,
    createJsonRpcApi,
    createRpc,
    extendClient,
    type ExtendedClient,
    type Rpc,
    type RpcResponseData,
} from '@solana/kit';

export function das({
    url,
}: {
    url: string;
}): <TClient extends object>(client: TClient) => ExtendedClient<TClient, { das: Rpc<DasApi> }> {
    return client => extendClient(client, { das: createDasRpc(url) });
}

export function createDasRpc(url: string): Rpc<DasApi> {
    const api = createJsonRpcApi<DasApi>({
        requestTransformer: request => ({ ...request, params: (request.params as unknown[])[0] }),
    });
    return createRpc({ api, transport: createDefaultRpcTransport({ url }) });
}

type DasApi = {
    getAsset(params: { id: string }): RpcResponseData<CompressedNft>;
    getAssetProof(params: { id: string }): RpcResponseData<CompressedNftProof>;
};

export type CompressedNft = {
    interface: string;
    id: string;
    content: {
        $schema: string;
        json_uri: string;
        files: {
            uri: string;
            cdn_uri: string;
            mime: string;
        }[];
        metadata: {
            attributes: {
                value: string;
                trait_type: string;
            }[];
            description: string;
            name: string;
            symbol: string;
            token_standard: string;
        };
        links: {
            external_url: string;
            image: string;
        };
    };
    authorities: {
        address: string;
        scopes: string[];
    }[];
    compression: {
        eligible: boolean;
        compressed: boolean;
        data_hash: string;
        creator_hash: string;
        asset_hash: string;
        tree: string;
        seq: number;
        leaf_id: number;
    };
    grouping: {
        group_key: string;
        group_value: string;
    }[];
    royalty: {
        royalty_model: string;
        target: null;
        percent: number;
        basis_points: number;
        primary_sale_happened: boolean;
        locked: boolean;
    };
    creators: {
        address: string;
        share: number;
        verified: boolean;
    }[];
    ownership: {
        frozen: boolean;
        delegated: boolean;
        delegate: string | null;
        ownership_model: string;
        owner: string;
    };
    supply: {
        print_max_supply: number;
        print_current_supply: number;
        edition_nonce: number | null;
    };
    mutable: boolean;
    burnt: boolean;
};

export type CompressedNftProof = {
    root: string;
    proof: string[];
    node_index: number;
    leaf: string;
    tree_id: string;
};
