import { reporters } from '@explorer/configs/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.test.ts'],
        reporters,
        // Type-level pins run as reported tests here; inside a runtime `it` they assert nothing.
        typecheck: { enabled: true, include: ['src/**/*.test-d.ts'] },
    },
});
