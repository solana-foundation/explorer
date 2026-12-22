import { describe, expect, it, vi } from 'vitest';

import { loadMlDsa44, MlDsa44LoadError } from '../load-ml-dsa-44';

vi.mock('@explorer/parsers/ml-dsa-44', () => {
    throw new Error('Failed to fetch dynamically imported module');
});

describe('loadMlDsa44', () => {
    it('should reject with an MlDsa44LoadError when the verifier chunk fails to load', async () => {
        await expect(loadMlDsa44()).rejects.toBeInstanceOf(MlDsa44LoadError);
    });
});
