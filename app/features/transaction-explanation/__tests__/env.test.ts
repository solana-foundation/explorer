import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getExplanationModel, STUB_MODEL } from '../env';

describe('getExplanationModel', () => {
    beforeEach(() => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', 'true');
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_MODEL', 'claude-haiku-5-5');
        vi.stubEnv('NEXT_PUBLIC_BOTID_ENABLED', 'true');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('should return the model id while the feature is on', () => {
        vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'production');

        expect(getExplanationModel()).toBe('claude-haiku-5-5');
    });

    it.each([
        ['the flag is not "true"', 'NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', '1'],
        ['BotID is off', 'NEXT_PUBLIC_BOTID_ENABLED', 'false'],
    ])('should return undefined when %s', (_name, variable, value) => {
        vi.stubEnv(variable, value);

        expect(getExplanationModel()).toBeUndefined();
    });

    it('should return the default model when no model id is set', () => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_MODEL', '');

        expect(getExplanationModel()).toBe('z-ai/glm-5.3-flash');
    });

    it('should return the stub outside production only', () => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_MODEL', STUB_MODEL);
        vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview');
        expect(getExplanationModel()).toBe(STUB_MODEL);

        vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'production');
        expect(getExplanationModel()).toBeUndefined();
    });
});
