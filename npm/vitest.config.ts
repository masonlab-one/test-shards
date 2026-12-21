import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
    // The end-to-end tests start real test runners; give them time on a cold CI machine.
    testTimeout: 120_000,
  },
});
