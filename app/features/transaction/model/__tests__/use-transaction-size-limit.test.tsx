import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useFeatureActivationSlot } from '@/app/entities/feature-gate/model/use-feature-activation-slot';

import { useTransactionSizeLimit } from '../use-transaction-size-limit';

const LEGACY_MESSAGE = new Uint8Array([0x01, 0x00]);
const V1_MESSAGE = new Uint8Array([0x81, 0x00]);
const V2_MESSAGE = new Uint8Array([0x82, 0x00]);
const ACTIVATION_SLOT = 447_120_000n;
const SIMD_0742_FEATURE = '8KTXNkRZFexjDHadwxurDbhuchNWptwkzPxVTgVDCMy9';

vi.mock('@/app/entities/feature-gate/model/use-feature-activation-slot', () => ({
    useFeatureActivationSlot: vi.fn(),
}));

function renderSizeLimit(source: Uint8Array | undefined, txSlot?: bigint) {
    return renderHook(() => useTransactionSizeLimit(source, txSlot)).result.current;
}

describe('useTransactionSizeLimit', () => {
    beforeEach(() => {
        vi.mocked(useFeatureActivationSlot).mockReset();
    });

    it('should return the legacy limit without reading the gate', () => {
        expect(renderSizeLimit(LEGACY_MESSAGE)).toBe(1232);
        expect(useFeatureActivationSlot).toHaveBeenCalledWith(SIMD_0742_FEATURE, { enabled: false });
    });

    it('should read the SIMD-0742 gate for a v1 transaction', () => {
        renderSizeLimit(V1_MESSAGE);

        expect(useFeatureActivationSlot).toHaveBeenCalledWith(SIMD_0742_FEATURE, { enabled: true });
    });

    it('should return undefined before the transaction loads', () => {
        expect(renderSizeLimit(undefined)).toBeUndefined();
    });

    it('should return undefined while the gate is unread', () => {
        vi.mocked(useFeatureActivationSlot).mockReturnValue(undefined);

        expect(renderSizeLimit(V1_MESSAGE)).toBeUndefined();
    });

    it.each([
        ['v1', V1_MESSAGE],
        ['v2', V2_MESSAGE],
    ])('should return 8192 for a %s transaction when the gate is active', (_version, message) => {
        vi.mocked(useFeatureActivationSlot).mockReturnValue(0n);

        expect(renderSizeLimit(message)).toBe(8192);
    });

    it('should return 4096 when the gate is not active', () => {
        vi.mocked(useFeatureActivationSlot).mockReturnValue(null);

        expect(renderSizeLimit(V1_MESSAGE)).toBe(4096);
    });

    it.each([
        [4096, 'before the activation slot', ACTIVATION_SLOT - 1n],
        [8192, 'at the activation slot', ACTIVATION_SLOT],
    ])('should return %s for a transaction that landed %s', (expected, _case, txSlot) => {
        vi.mocked(useFeatureActivationSlot).mockReturnValue(ACTIVATION_SLOT);

        expect(renderSizeLimit(V1_MESSAGE, txSlot)).toBe(expected);
    });
});
