import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    proxy: {
      '/api/v1': {
        target: process.env.VITE_GATEWAY_URL || 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
    },
  },
});

