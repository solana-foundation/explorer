import { describe, expect, it } from 'vitest';

import { SQUADS_PROGRAM_ADDRESS, SQUADS_V3_ADDRESS, SQUADS_V4_ADDRESS } from '../program-ids';

describe('program ids', () => {
    it('should pin the Squads program ids', () => {
        expect(SQUADS_V3_ADDRESS).toBe('SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu');
        expect(SQUADS_V4_ADDRESS).toBe('SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf');
    });

    it('should map each Squads version to its program id', () => {
        expect(SQUADS_PROGRAM_ADDRESS).toEqual({ v3: SQUADS_V3_ADDRESS, v4: SQUADS_V4_ADDRESS });
    });
});
