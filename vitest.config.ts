import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@lr/sim-core': r('./packages/sim-core/src/index.ts'),
      '@lr/content': r('./packages/content/src/index.ts'),
      '@lr/balance': r('./packages/balance/src/index.ts'),
      '@lr/survival': r('./packages/survival/src/index.ts'),
      '@lr/defense': r('./packages/defense/src/index.ts'),
      '@lr/meta': r('./packages/meta/src/index.ts'),
    },
  },
  test: {
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts'],
    environment: 'node',
  },
});
