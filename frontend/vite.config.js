import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Node.js API (../backend) runs on :8000 during development.
// /api and uploaded files (/uploads) are forwarded there, so the frontend never hard-codes a host.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
});
