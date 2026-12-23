import { address, type GetAccountInfoApi, type Rpc } from '@solana/kit';
import { describe, expect, it, vi } from 'vitest';

import { toBase64 } from '@/app/shared/lib/bytes';

import { fetchFeatureActivationSlot, parseActivationSlotPayload } from '../fetch-feature-activation-slot';

const FEATURE = address('8KTXNkRZFexjDHadwxurDbhuchNWptwkzPxVTgVDCMy9');
const FEATURE_PROGRAM = 'Feature111111111111111111111111111111111111';
const SYSTEM_PROGRAM = '11111111111111111111111111111111';

function rpcReturning(account: { data: string; owner: string } | null): Rpc<GetAccountInfoApi> {
    return {
        getAccountInfo: vi.fn().mockReturnValue({
            send: vi
                .fn()
                .mockResolvedValue({ value: account && { data: [account.data, 'base64'], owner: account.owner } }),
        }),
    } as unknown as Rpc<GetAccountInfoApi>;
}

describe('fetchFeatureActivationSlot', () => {
    it('should return the activation slot of an activated feature', async () => {
        const rpc = rpcReturning({
            data: toBase64(new Uint8Array([1, 42, 0, 0, 0, 0, 0, 0, 0])),
            owner: FEATURE_PROGRAM,
        });

        await expect(fetchFeatureActivationSlot(rpc, FEATURE)).resolves.toBe(42n);
    });

    it('should return slot 0 for a feature activated at genesis', async () => {
        const rpc = rpcReturning({ data: 'AQAAAAAAAAAA', owner: FEATURE_PROGRAM });

        await expect(fetchFeatureActivationSlot(rpc, FEATURE)).resolves.toBe(0n);
    });

    it('should return null for a staged feature that is not activated', async () => {
        const rpc = rpcReturning({ data: toBase64(new Uint8Array(9)), owner: FEATURE_PROGRAM });

        await expect(fetchFeatureActivationSlot(rpc, FEATURE)).resolves.toBeNull();
    });

    it('should return null when the feature account does not exist', async () => {
        await expect(fetchFeatureActivationSlot(rpcReturning(null), FEATURE)).resolves.toBeNull();
    });

    it('should return null for a funded System-owned account with no data', async () => {
        const rpc = rpcReturning({ data: '', owner: SYSTEM_PROGRAM });

        await expect(fetchFeatureActivationSlot(rpc, FEATURE)).resolves.toBeNull();
    });

    // The owner check, not the empty-data case: a System-owned account can hold bytes that decode to a slot,
    // and only rejecting it on owner keeps that from reading as an activation.
    it('should return null for a System-owned account that holds feature-shaped data', async () => {
        const rpc = rpcReturning({
            data: toBase64(new Uint8Array([1, 42, 0, 0, 0, 0, 0, 0, 0])),
            owner: SYSTEM_PROGRAM,
        });

        await expect(fetchFeatureActivationSlot(rpc, FEATURE)).resolves.toBeNull();
    });

    it('should read the feature account in base64', async () => {
        const rpc = rpcReturning(null);

        await fetchFeatureActivationSlot(rpc, FEATURE);

        expect(rpc.getAccountInfo).toHaveBeenCalledWith(FEATURE, expect.objectContaining({ encoding: 'base64' }));
    });
});

describe('parseActivationSlotPayload', () => {
    it('should parse a slot string into a bigint', () => {
        expect(parseActivationSlotPayload({ slot: '42' })).toBe(42n);
    });

    it('should parse a genesis slot', () => {
        expect(parseActivationSlotPayload({ slot: '0' })).toBe(0n);
    });

    it('should read null as not activated', () => {
        expect(parseActivationSlotPayload({ slot: null })).toBeNull();
    });

    // `BigInt('')` is `0n`, so an empty slot must be rejected rather than read as a gate active since genesis.
    it.each([
        ['an empty string', { slot: '' }],
        ['a padded number', { slot: ' 7 ' }],
        ['a non-numeric string', { slot: 'soon' }],
        ['a missing slot', {}],
        ['a non-object body', 'nope'],
    ])('should throw on %s', (_reason, body) => {
        expect(() => parseActivationSlotPayload(body)).toThrow();
    });
});
