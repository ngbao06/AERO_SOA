import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          charts: ['chart.js', 'react-chartjs-2'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: {
    port: 3001,
    proxy: {
      '/api/v1': {
        target: process.env.VITE_GATEWAY_URL || 'http://localhost',
        changeOrigin: true,
      },
      '/grafana': {
        target: process.env.VITE_GATEWAY_URL || 'http://localhost',
        changeOrigin: true,
        ws: true,
      },
      '/prometheus': {
        target: process.env.VITE_GATEWAY_URL || 'http://localhost',
        changeOrigin: true,
      },
    },
  },
});

