import { defineConfig } from 'vitest/config';
import path from 'node:path';

const root = path.resolve(__dirname);

export default defineConfig({
  resolve: {
    alias: {
      '@shared-core/brand': path.join(root, '../../packages/shared-core/src/brand/tokens.ts'),
      '@shared-core/i18n': path.join(root, '../../packages/shared-core/src/i18n/index.ts'),
      '@shared-core/services': path.join(root, '../../packages/shared-core/src/network/service-signatures.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
