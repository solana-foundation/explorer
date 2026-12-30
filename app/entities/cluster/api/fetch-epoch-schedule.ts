import { getRpc } from '@shared/lib/rpc';
import type { EpochSchedule } from '@utils/epoch-schedule';

export async function fetchEpochSchedule(url: string): Promise<EpochSchedule> {
    return getRpc(url).getEpochSchedule().send();
}
