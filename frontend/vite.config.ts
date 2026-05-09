import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom') || id.includes('scheduler') || id.includes('zustand')) {
            return 'react-vendor';
          }
          if (id.includes('recharts') || id.includes('d3-')) return 'charts-vendor';
          if (id.includes('leaflet') || id.includes('@react-google-maps')) return 'maps-vendor';
          if (id.includes('framer-motion')) return 'motion-vendor';
          if (id.includes('lucide-react')) return 'icons-vendor';
          return undefined;
        }
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4100',
        changeOrigin: true,
        ws: true
      },
      '/socket.io': {
        target: 'http://127.0.0.1:4100',
        changeOrigin: true,
        ws: true
      }
    }
  }
});
