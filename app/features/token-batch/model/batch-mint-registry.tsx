'use client';

import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';

import type { MintInfo } from '../lib/types';

type BatchMintRegistry = {
    register: (mint: string, decimals: number) => void;
    getUniqueMint: () => MintInfo | undefined;
};

const BatchMintRegistryContext = createContext<BatchMintRegistry | undefined>(undefined);

export function BatchMintRegistryProvider({ children }: { children: ReactNode }) {
    const [mints, setMints] = useState<Map<string, number>>(new Map());

    const register = useCallback((mint: string, decimals: number) => {
        setMints(prev => {
            if (prev.get(mint) === decimals) return prev;
            const next = new Map(prev);
            next.set(mint, decimals);
            return next;
        });
    }, []);

    const getUniqueMint = useCallback((): MintInfo | undefined => {
        const entry = [...mints.entries()][0];
        if (mints.size !== 1 || !entry) return undefined;
        const [mint, decimals] = entry;
        return { decimals, mint };
    }, [mints]);

    const value = useMemo(() => ({ getUniqueMint, register }), [getUniqueMint, register]);

    return <BatchMintRegistryContext.Provider value={value}>{children}</BatchMintRegistryContext.Provider>;
}

export function useBatchMintRegistry(): BatchMintRegistry | undefined {
    return useContext(BatchMintRegistryContext);
}
