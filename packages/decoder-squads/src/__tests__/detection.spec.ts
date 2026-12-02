import { address } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { detectSquadsAccountType } from '../detection';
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
});

async function anchorAccountData(accountName: string): Promise<Uint8Array> {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`account:${accountName}`));
    const data = new Uint8Array(64);
    data.set(new Uint8Array(hash).subarray(0, 8));
    return data;
}
