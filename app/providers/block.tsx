'use client';

import { type BlockData, fetchBlock as fetchBlockBySlot } from '@entities/block-data';
import { getRpc } from '@entities/cluster';
import * as Cache from '@providers/cache';
import { useCacheEntry } from '@providers/cache-entry';
import { useCluster } from '@providers/cluster';
import type { Address, Slot } from '@solana/kit';
import { Cluster } from '@utils/cluster';
import React from 'react';

import { Logger } from '@/app/shared/lib/logger';

export enum FetchStatus {
    Fetching,
    FetchFailed,
    Fetched,
}

export enum ActionType {
    Update,
    Clear,
}

type Block = {
    block?: BlockData;
    blockLeader?: Address | undefined;
    childSlot?: Slot | undefined;
    childLeader?: Address | undefined;
    parentLeader?: Address | undefined;
};

type State = Cache.State<Block>;
type Dispatch = Cache.Dispatch<Block>;

const StateContext = React.createContext<State | undefined>(undefined);
const DispatchContext = React.createContext<Dispatch | undefined>(undefined);

type BlockProviderProps = { children: React.ReactNode };

export function BlockProvider({ children }: BlockProviderProps) {
    const { url } = useCluster();
    const [state, dispatch] = Cache.useReducer<Block>(url);

    React.useEffect(() => {
        dispatch({ type: ActionType.Clear, url });
    }, [dispatch, url]);

    return (
        <StateContext.Provider value={state}>
            <DispatchContext.Provider value={dispatch}>{children}</DispatchContext.Provider>
        </StateContext.Provider>
    );
}

export function useBlock(key: number): Cache.CacheEntry<Block> | undefined {
    const context = React.useContext(StateContext);

    if (!context) {
        throw new Error(`useBlock must be used within a BlockProvider`);
    }

    return useCacheEntry(context.entries, key);
}

export async function fetchBlock(dispatch: Dispatch, url: string, cluster: Cluster, slot: number) {
    dispatch({
        key: slot,
        status: FetchStatus.Fetching,
        type: ActionType.Update,
        url,
    });

    let status: FetchStatus;
    let data: Block | undefined = undefined;

    try {
        data = await loadBlock({ cluster, slot, url });
        status = FetchStatus.Fetched;
    } catch (err) {
        status = FetchStatus.FetchFailed;
        if (cluster !== Cluster.Custom) {
            Logger.error(err, { url });
        }
    }

    dispatch({
        data,
        key: slot,
        status,
        type: ActionType.Update,
        url,
    });
}

// The slot layout unmounts on navigation. Keep at most one full block across visits.
const REVISIT_MS = 5_000;
type BlockRequest = { cluster: Cluster; slot: number; url: string };
let recentBlock: (BlockRequest & { data: Block; expires: number; timer: ReturnType<typeof setTimeout> }) | undefined;

async function loadBlock({ cluster, slot, url }: BlockRequest): Promise<Block> {
    if (
        recentBlock &&
        recentBlock.slot === slot &&
        recentBlock.cluster === cluster &&
        recentBlock.url === url &&
        performance.now() < recentBlock.expires
    ) {
        return recentBlock.data;
    }

    const rpc = getRpc(url);
    const block = await fetchBlockBySlot(url, slot);
    if (block === null) {
        return {};
    }
    const childSlot = (await rpc.getBlocks(BigInt(slot + 1), BigInt(slot + 100)).send()).at(0);
    const firstLeaderSlot = block.parentSlot;

    let leaders: Address[] = [];
    try {
        const lastLeaderSlot = childSlot ?? BigInt(slot);
        const slotLeadersLimit = Number(lastLeaderSlot - block.parentSlot + 1n);
        leaders = await rpc.getSlotLeaders(firstLeaderSlot, slotLeadersLimit).send();
    } catch (_err) {
        // ignore errors
    }

    const getLeader = (leaderSlot: Slot | bigint | number): Address | undefined => {
        const leaderIndex = Number(BigInt(leaderSlot) - firstLeaderSlot);
        return leaders.at(leaderIndex);
    };

    const data = {
        block,
        blockLeader: getLeader(slot),
        childLeader: childSlot !== undefined ? getLeader(childSlot) : undefined,
        childSlot,
        parentLeader: getLeader(block.parentSlot),
    };
    if (
        typeof window !== 'undefined' &&
        cluster !== Cluster.Custom &&
        data.childLeader &&
        data.parentLeader &&
        data.blockLeader
    ) {
        clearTimeout(recentBlock?.timer);
        recentBlock = {
            cluster,
            data,
            expires: performance.now() + REVISIT_MS,
            slot,
            timer: setTimeout(() => {
                recentBlock = undefined;
            }, REVISIT_MS),
            url,
        };
    }
    return data;
}

export function useFetchBlock() {
    const dispatch = React.useContext(DispatchContext);
    if (!dispatch) {
        throw new Error(`useFetchBlock must be used within a BlockProvider`);
    }

    const { cluster, url } = useCluster();
    return React.useCallback((key: number) => fetchBlock(dispatch, url, cluster, key), [dispatch, cluster, url]);
}
