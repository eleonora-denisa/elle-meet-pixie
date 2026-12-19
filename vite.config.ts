import { defineConfig } from 'vite';

// Relative base so the same build works on GitHub Pages (/elle-meet-pixie/) and locally.
export default defineConfig({
  base: './',
  server: { port: 5173, host: '127.0.0.1' },
  preview: { port: 4173, host: '127.0.0.1' },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
