import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Python backend (Django / FastAPI) will run on :8000 during development.
// Every request to /api is forwarded there, so the frontend never hard-codes a host.
export default defineConfig({
  plugins: [react()],

  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },

  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    allowedHosts: [
      'advocates-e-diary.rvtechnologies.in'
    ],
  },
});
