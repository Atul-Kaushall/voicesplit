import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Port 3000 everywhere (dev, preview, Docker) so the app is always at http://localhost:3000
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
  },
  preview: {
    host: true,
    port: 3000,
    allowedHosts: true,
  },
});
