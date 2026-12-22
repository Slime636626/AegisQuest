import { defineConfig } from 'vitest/config';
import path from 'node:path';

const root = path.resolve(__dirname);

export default defineConfig({
  resolve: {
    alias: {
      '@aegisquest/protocol': path.join(root, 'packages/protocol/src/index.ts'),
      '@aegisquest/shared-core': path.join(root, 'packages/shared-core/src/index.ts'),
      '@aegisquest/backend': path.join(root, 'apps/backend/src/index.ts'),
      '@aegisquest/network-dns': path.join(root, 'agents/network-dns/src/index.ts'),
      '@aegisquest/linux-daemon': path.join(root, 'agents/linux-daemon/src/index.ts'),
      '@aegisquest/apple-mdm': path.join(root, 'agents/apple-swift/mdm-generator/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    globals: true,
    testTimeout: 30000,
    include: ['tests/acceptance/**/*.test.ts'],
  },
});
