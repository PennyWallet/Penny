/**
 * Vite config for the PWA. Port 5173 (PWA_ORIGIN).
 *
 * Roadmap: R5.01, R5.11 · Status: minimal valid config from the scaffold; add vite-plugin-pwa in R5.11.
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
});
