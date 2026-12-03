import { address } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { BATCH_DISCRIMINATOR, detectSquadsAccountType } from '../detection';
import { SQUADS_V4_ADDRESS } from '../program-ids';

const SYSTEM_PROGRAM_ADDRESS = address('11111111111111111111111111111111');

describe('detectSquadsAccountType', () => {
    it('should detect a Batch account', async () => {
        expect(detectSquadsAccountType(SQUADS_V4_ADDRESS, await anchorAccountData('Batch'))).toBe('batch');
    });

    it('should detect a VaultTransaction account', async () => {
        expect(detectSquadsAccountType(SQUADS_V4_ADDRESS, await anchorAccountData('VaultTransaction'))).toBe(
            'vaultTransaction',
        );
    });

    it('should return undefined when not owned by the Squads v4 program', async () => {
        expect(detectSquadsAccountType(SYSTEM_PROGRAM_ADDRESS, await anchorAccountData('Batch'))).toBeUndefined();
    });

    it('should return undefined for another Squads account such as Proposal', async () => {
        expect(detectSquadsAccountType(SQUADS_V4_ADDRESS, await anchorAccountData('Proposal'))).toBeUndefined();
    });

    it('should return undefined for data shorter than the discriminator', () => {
        expect(detectSquadsAccountType(SQUADS_V4_ADDRESS, new Uint8Array(4))).toBeUndefined();
    });

    it('should return undefined for a Batch discriminator without its last byte', async () => {
        const discriminator = await anchorDiscriminator('Batch');
        // ensure discriminator is correct for test
        expect(Array.from(discriminator)).toEqual(BATCH_DISCRIMINATOR);

        expect(
            detectSquadsAccountType(SQUADS_V4_ADDRESS, discriminator.subarray(0, discriminator.length - 1)),
        ).toBeUndefined();
    });
});

async function anchorAccountData(accountName: string): Promise<Uint8Array> {
    const data = new Uint8Array(64);
    data.set(await anchorDiscriminator(accountName));
    return data;
}

async function anchorDiscriminator(accountName: string): Promise<Uint8Array> {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`account:${accountName}`));
    return new Uint8Array(hash).subarray(0, 8);
}
