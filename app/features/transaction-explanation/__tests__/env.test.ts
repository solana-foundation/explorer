import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getExplanationModel, isExplanationDebug, isExplanationEnabled } from '../env';

describe('isExplanationEnabled', () => {
    beforeEach(() => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', 'true');
        vi.stubEnv('NEXT_PUBLIC_BOTID_ENABLED', 'true');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('should be true while the flag and BotID are on', () => {
        expect(isExplanationEnabled()).toBe(true);
    });

    it.each([
        ['the flag is not "true"', 'NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', '1'],
        ['BotID is off', 'NEXT_PUBLIC_BOTID_ENABLED', 'false'],
    ])('should be false when %s', (_name, variable, value) => {
        vi.stubEnv(variable, value);

        expect(isExplanationEnabled()).toBe(false);
    });
});

describe('getExplanationModel', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it.each([
        ['the model of the environment', 'claude-haiku-5-5', 'claude-haiku-5-5'],
        ['the default model when the variable is unset', '', 'z-ai/glm-5.3-flash:US'],
    ])('should return %s', (_name, value, expected) => {
        vi.stubEnv('TRANSACTION_EXPLANATION_MODEL', value);

        expect(getExplanationModel()).toBe(expected);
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
