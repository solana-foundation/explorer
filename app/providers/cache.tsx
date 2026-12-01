import { getOwn } from '@shared/lib/object';
import React from 'react';

export enum FetchStatus {
    Fetching,
    FetchFailed,
    Fetched,
}

export type CacheEntry<T> = {
    status: FetchStatus;
    data?: T | undefined;
};

export function isFetchingWithoutData<T>(entry: CacheEntry<T>): boolean {
    return entry.status === FetchStatus.Fetching && entry.data === undefined;
}

export type State<T> = {
    entries: {
        [key: string]: CacheEntry<T>;
    };
    url: string;
};

export enum ActionType {
    Update,
    Clear,
}

export type Update<T> = {
    type: ActionType.Update;
    url: string;
    key: string | number;
    status: FetchStatus;
    data?: T | undefined;
};

export type Clear = {
    type: ActionType.Clear;
    url: string;
    // When provided, clears only this entry; otherwise clears the whole cache.
    key?: string | number;
};

export type Action<T> = Update<T> | Clear;
export type Dispatch<T> = (action: Action<T>) => void;
type Reconciler<T, U> = (entry: T | undefined, update: U | undefined) => T | undefined;

function defaultReconciler<T>(entry: T | undefined, update: T | undefined) {
    if (entry) {
        if (update) {
            return {
                ...entry,
                ...update,
            };
        } else {
            return entry;
        }
    } else {
        return update;
    }
}

function defaultReducer<T>(state: State<T>, action: Action<T>) {
    return reducer(state, action, defaultReconciler);
}

export function useReducer<T>(url: string) {
    return React.useReducer(defaultReducer<T>, { entries: {}, url } satisfies State<T>);
}

export function useCustomReducer<T, U>(url: string, reconciler: Reconciler<T, U>) {
    const customReducer = React.useMemo(() => {
        return (state: State<T>, action: Action<U>) => {
            return reducer(state, action, reconciler);
        };
    }, [reconciler]);
    return React.useReducer(customReducer, { entries: {}, url } satisfies State<T>);
}

export function reducer<T, U>(state: State<T>, action: Action<U>, reconciler: Reconciler<T, U>): State<T> {
    if (action.type === ActionType.Clear) {
        // Per-key clear: drop just one entry, leaving sibling addresses intact.
        if (action.key !== undefined) {
            if (action.url !== state.url) return state;
            const entries = { ...state.entries };
            delete entries[action.key];
            return { ...state, entries };
        }
        return { entries: {}, url: action.url };
    } else if (action.url !== state.url) {
        return state;
    }

    switch (action.type) {
        case ActionType.Update: {
            const key = action.key;
            const entry = getOwn(state.entries, key);
            const entries = {
                ...state.entries,
                [key]: {
                    ...entry,
                    data: reconciler(entry?.data, action.data),
                    status: action.status,
                },
            };
            return { ...state, entries };
        }
    }
}
