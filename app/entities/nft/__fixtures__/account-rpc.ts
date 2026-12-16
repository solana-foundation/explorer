import { MPL_TOKEN_METADATA_PROGRAM_ADDRESS } from '@explorer/decoder-mpl-token-metadata/program-ids';
import {
    type AccountInfoBase,
    type Address,
    type GetAccountInfoApi,
    lamports,
    type ReadonlyUint8Array,
    type Rpc,
} from '@solana/kit';
import { vi } from 'vitest';

import { rpcStub, rpcValueStub } from '@/app/__tests__/mock-rpc';
import { httpError } from '@/app/__tests__/rpc-errors';

export function makeAccountRpc(accounts: ReadonlyMap<Address, ReadonlyUint8Array>): Rpc<GetAccountInfoApi> {
    return rpcValueStub({
        getAccountInfo: vi.fn((address: Address) => rpcAccount(accounts.get(address))),
    }) as unknown as Rpc<GetAccountInfoApi>;
}

export function makeRateLimitedRpc(accounts: ReadonlyMap<Address, ReadonlyUint8Array>): Rpc<GetAccountInfoApi> {
    const rateLimited = new Set<Address>();
    return rpcValueStub({
        getAccountInfo: vi.fn((address: Address) => {
            if (rateLimited.has(address)) return rpcAccount(accounts.get(address));
            rateLimited.add(address);
            throw httpError(429);
        }),
    }) as unknown as Rpc<GetAccountInfoApi>;
}

export function makeFailingRpc(): Rpc<GetAccountInfoApi> {
    return rpcStub({
        getAccountInfo: vi.fn().mockRejectedValue(new Error('rpc failed')),
    }) as unknown as Rpc<GetAccountInfoApi>;
}

export function rpcAccount(
    data: ReadonlyUint8Array | undefined,
): (AccountInfoBase & { data: [string, 'base64'] }) | null {
    if (!data) return null;
    return {
        data: [Buffer.from(data).toString('base64'), 'base64'],
        executable: false,
        lamports: lamports(1_000_000n),
        owner: MPL_TOKEN_METADATA_PROGRAM_ADDRESS,
        space: BigInt(data.length),
    };
}
