import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/portfolio/weird-numbers/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  test: {
    testTimeout: 120000,
  },
});
