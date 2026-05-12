/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    headers: {
      // Required for SharedArrayBuffer (future). Harmless to enable now.
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  build: {
    target: 'es2022',
  },
  optimizeDeps: {
    exclude: ['@gpu-mind/core'],
  },
});
