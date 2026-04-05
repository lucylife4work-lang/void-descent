import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  base: '/void-descent/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
