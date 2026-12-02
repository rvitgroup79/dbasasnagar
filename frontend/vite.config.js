import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The Node.js API (../backend) address comes from VITE_API_URL in .env (default http://localhost:8000).
// /api and uploaded files (/uploads) are forwarded there, so the browser stays on one origin:
// the session cookie works without CORS and the frontend never hard-codes a host.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Accept "http://host:port", "http://host:port/" or "http://host:port/api".
  const apiUrl = (env.VITE_API_URL || 'http://localhost:8000').trim().replace(/\/+$/, '').replace(/\/api$/, '');
  const proxy = {
    '/api': { target: apiUrl, changeOrigin: true },
    '/uploads': { target: apiUrl, changeOrigin: true },
  };

  return {
    plugins: [react()],
    server: { port: 5173, proxy },
    preview: { proxy },
  };
});
