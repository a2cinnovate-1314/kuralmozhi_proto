import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    pool: 'vmThreads',
    include: ['src/tests/**/*.test.ts'],
  },
});
