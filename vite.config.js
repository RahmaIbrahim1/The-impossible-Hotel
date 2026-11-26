import { defineConfig } from 'vite';

export default defineConfig({
  base: '/The-impossible-Hotel/',

  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },

  assetsInclude: ['**/*.woff'],
});
