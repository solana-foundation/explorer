import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useFeatureActivationSlot } from '@/app/entities/feature-gate/model/use-feature-activation-slot';

import { useTransactionSizeLimit } from '../use-transaction-size-limit';

const LEGACY_MESSAGE = new Uint8Array([0x01, 0x00]);
const V0_MESSAGE = new Uint8Array([0x80, 0x00]);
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

    it.each([
        ['skip', 'before the transaction loads', undefined, false],
        ['skip', 'for a legacy transaction', LEGACY_MESSAGE, false],
        ['skip', 'for a v0 transaction', V0_MESSAGE, false],
        ['read', 'for a v1 transaction', V1_MESSAGE, true],
        ['read', 'for a v2 transaction', V2_MESSAGE, true],
    ])('should %s the SIMD-0742 gate %s', (_action, _case, source, enabled) => {
        renderSizeLimit(source);

        expect(useFeatureActivationSlot).toHaveBeenCalledWith(SIMD_0742_FEATURE, { enabled });
    });

    it.each([
        ['legacy', LEGACY_MESSAGE],
        ['v0', V0_MESSAGE],
    ])('should return 1232 for a %s transaction', (_version, message) => {
        expect(renderSizeLimit(message)).toBe(1232);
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

    it('should treat the gate as active now for a non-zero activation slot with no tx slot', () => {
        vi.mocked(useFeatureActivationSlot).mockReturnValue(ACTIVATION_SLOT);

        expect(renderSizeLimit(V1_MESSAGE)).toBe(8192);
    });

    it.each([
        [4096, 'before the activation slot', ACTIVATION_SLOT - 1n],
        [8192, 'at the activation slot', ACTIVATION_SLOT],
    ])('should return %s for a transaction that landed %s', (expected, _case, txSlot) => {
        vi.mocked(useFeatureActivationSlot).mockReturnValue(ACTIVATION_SLOT);

        expect(renderSizeLimit(V1_MESSAGE, txSlot)).toBe(expected);
    });
});
