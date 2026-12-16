import { type CompressedNft, type CompressedNftProof, createDasRpc } from '@entities/cluster';
import { isRpcMisconfigError } from '@shared/lib/rpc-errors';
import { isSolanaError, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR } from '@solana/kit';
import useSWRImmutable from 'swr/immutable';

export type { CompressedNft, CompressedNftProof } from '@entities/cluster';

export function useMetadataJsonLink(url: string | null, options?: { suspense?: boolean }) {
    const { data, error } = useSWRImmutable(
        url,
        async () => {
            if (!url) return null;
            const response = await fetch(url);
            const json = await response.json();
            return json;
        },
        { ...(options?.suspense !== undefined && { suspense: options.suspense }) },
    );
    return error ? null : data;
}

export function useCompressedNft({ address, url }: { address: string; url: string }): CompressedNft | null {
    const { data, error } = useSWRImmutable(
        ['getAsset', address, url],
        async ([_prefix, address, url]): Promise<CompressedNft | null> => {
            try {
                const response = await createDasRpc(url).getAsset({ id: address }).send();
                return 'error' in response ? null : response.result;
            } catch (error) {
                if (isRpcMisconfigError(error)) return null;
                throw readableError(error);
            }
        },
        { suspense: true },
    );
    return error ? null : (data ?? null);
}

export function useCompressedNftProof({ address, url }: { address: string; url: string }): CompressedNftProof | null {
    const { data, error } = useSWRImmutable(
        ['getAssetProof', address, url],
        async ([_prefix, address, url]): Promise<CompressedNftProof> => {
            try {
                const response = await createDasRpc(url).getAssetProof({ id: address }).send();
                if ('error' in response) throw new Error(response.error.message);
                return response.result;
            } catch (error) {
                throw readableError(error);
            }
        },
        { suspense: true },
    );
    return error ? null : (data ?? null);
}

function readableError(error: unknown): unknown {
    return isSolanaError(error, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR)
        ? new Error(`DAS request failed with HTTP ${error.context.statusCode}`, { cause: error })
        : error;
}
