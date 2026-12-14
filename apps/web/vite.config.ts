// Settings for Vite, which serves the web app while developing (`pnpm dev`, with instant
// reload) and bundles it into plain files in dist/ for production (`pnpm build`).
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { serviceWorkerPlugin } from './scripts/service-worker-build.ts';

export default defineConfig({
  plugins: [react(), serviceWorkerPlugin()],
  server: {
    port: 5173,
    // While developing, API requests go to the server running on port 8100. Start that
    // server with PUBLIC_BASE_URL=http://localhost:5173 so its Origin check accepts the browser.
    proxy: { '/api': 'http://localhost:8100' },
  },
  build: {
    outDir: 'dist',
    // No source maps in production: smaller image, and the source is on GitHub anyway.
    sourcemap: false,
  },
});
