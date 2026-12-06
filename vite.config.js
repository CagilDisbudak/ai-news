import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/ai-news/',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    // Canlı API'lere bağlanan duman testi yalnızca `npm run test:live` ile çalışır
    exclude: process.env.LIVE ? ['node_modules/**'] : ['node_modules/**', '**/*.integration.test.js'],
  },
});
