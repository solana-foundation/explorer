import { getRpc } from '@shared/lib/rpc';

export async function fetchFirstAvailableBlock(url: string): Promise<bigint> {
    return getRpc(url).getFirstAvailableBlock().send();
}
