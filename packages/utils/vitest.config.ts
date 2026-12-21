import { reporters } from '@explorer/configs/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.test.ts'],
        reporters,
        typecheck: { enabled: true, include: ['src/**/*.test-d.ts'] },
    },
});
