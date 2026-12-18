// @vitest-environment jsdom
import { toConnectableUrl } from '@entities/cluster/lib/connectable-url';
import { address } from '@solana/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readCachedActivationSlot, writeCachedActivationSlot } from '../activation-slot-cache';

const ENDPOINT = toConnectableUrl('https://edgenet.solana.com');
const FEATURE = address('8KTXNkRZFexjDHadwxurDbhuchNWptwkzPxVTgVDCMy9');
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

describe('activation-slot-cache', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => vi.useRealTimers());

    it('should round-trip an activation slot', () => {
        writeCachedActivationSlot(ENDPOINT, FEATURE, 447_120_000n);

        expect(readCachedActivationSlot(ENDPOINT, FEATURE)).toBe(447_120_000n);
    });

    it('should serve a not-activated answer within the TTL', () => {
        writeCachedActivationSlot(ENDPOINT, FEATURE, null);

        expect(readCachedActivationSlot(ENDPOINT, FEATURE)).toBeNull();
    });

    it('should keep an activated slot past the not-activated TTL', () => {
        vi.useFakeTimers();
        vi.setSystemTime(0);
        writeCachedActivationSlot(ENDPOINT, FEATURE, 7n);

        vi.setSystemTime(TWO_HOURS_MS);

        expect(readCachedActivationSlot(ENDPOINT, FEATURE)).toBe(7n);
    });

    it('should expire a not-activated answer past the TTL', () => {
        vi.useFakeTimers();
        vi.setSystemTime(0);
        writeCachedActivationSlot(ENDPOINT, FEATURE, null);

        vi.setSystemTime(TWO_HOURS_MS);

        expect(readCachedActivationSlot(ENDPOINT, FEATURE)).toBeUndefined();
    });

    it('should return undefined when nothing is stored', () => {
        expect(readCachedActivationSlot(ENDPOINT, FEATURE)).toBeUndefined();
    });

    it('should return undefined for a corrupt entry', () => {
        localStorage.setItem(`feature-activation-slot:${ENDPOINT}:${FEATURE}`, 'not json');

        expect(readCachedActivationSlot(ENDPOINT, FEATURE)).toBeUndefined();
    });

    it('should key by endpoint so another cluster does not read this answer', () => {
        writeCachedActivationSlot(ENDPOINT, FEATURE, 7n);

        expect(
            readCachedActivationSlot(toConnectableUrl('https://api.mainnet-beta.solana.com'), FEATURE),
        ).toBeUndefined();
    });
});
