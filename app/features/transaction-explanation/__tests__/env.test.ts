import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getExplanationModel, isExplanationDebug } from '../env';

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

        expect(getExplanationModel()).toBe('z-ai/glm-5.3-flash:US');
    });
});

describe('isExplanationDebug', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it.each([
        ['on when the variable is unset', '', true],
        ['off when the variable is "false"', 'false', false],
    ])('should be %s', (_name, value, expected) => {
        vi.stubEnv('TRANSACTION_EXPLANATION_DEBUG', value);

        expect(isExplanationDebug()).toBe(expected);
    });
});
