import { defineConfig } from 'vite';
import path from 'node:path';

const root = path.resolve(__dirname);

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  resolve: {
    alias: {
      '@shared-core/brand': path.join(root, '../../packages/shared-core/src/brand/tokens.ts'),
      '@shared-core/i18n': path.join(root, '../../packages/shared-core/src/i18n/index.ts'),
      '@shared-core/services': path.join(root, '../../packages/shared-core/src/network/service-signatures.ts'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
});
