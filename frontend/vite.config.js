import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The Node.js API (../backend) address comes from VITE_API_URL in .env (default http://localhost:8000).
// /api and uploaded files (/uploads) are forwarded there, so the browser stays on one origin:
// the session cookie works without CORS and the frontend never hard-codes a host.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'ALLOWED_HOSTS']);
  // Accept "http://host:port", "http://host:port/" or "http://host:port/api".
  const apiUrl = (env.VITE_API_URL || 'http://localhost:8000').trim().replace(/\/+$/, '').replace(/\/api$/, '');
  const proxy = {
    '/api': { target: apiUrl, changeOrigin: true },
    '/uploads': { target: apiUrl, changeOrigin: true },
  };
  // Domain names this server may be opened at (Vite refuses any other host since v6, to stop
  // DNS-rebinding attacks; localhost always works). Add more, comma-separated, with
  // ALLOWED_HOSTS in .env — a leading dot allows every subdomain, e.g. ".example.com".
  const allowedHosts = [
    'advocates-e-diary.rvtechnologies.in', // staging
    'dbasasnagar.com', 'www.dbasasnagar.com', // live site
    ...(env.ALLOWED_HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean),
  ];

  return {
    plugins: [react()],
    server: { port: 5173, proxy, allowedHosts },
    preview: { proxy, allowedHosts },
  };
});
