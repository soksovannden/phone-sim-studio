import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: false,
    host: true,
  },
  build: {
    target: ['es2022', 'safari15'],
    outDir: 'dist',
  },
});
