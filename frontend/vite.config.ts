import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const { LABELLENS_API_PROXY_TARGET = 'http://127.0.0.1:8000' } = loadEnv(mode, '.', 'LABELLENS_');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': LABELLENS_API_PROXY_TARGET,
        '/health': LABELLENS_API_PROXY_TARGET,
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      css: true,
    },
  };
});

