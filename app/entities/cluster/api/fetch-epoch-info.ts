import { getRpc } from '@shared/lib/rpc';

import type { EpochInfo } from '../lib/types';

export async function fetchEpochInfo(url: string): Promise<EpochInfo> {
    return getRpc(url).getEpochInfo().send();
}
