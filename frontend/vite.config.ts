import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy: { '/api': process.env.NETOPS_BACKEND || 'http://127.0.0.1:8000' } },
  preview: { proxy: { '/api': process.env.NETOPS_BACKEND || 'http://127.0.0.1:8000' } },
  build: { rollupOptions: { output: { manualChunks: {
    topology: ['@xyflow/react'],
    validation: ['zod'],
    interface: ['react', 'react-dom', '@tanstack/react-query', '@tanstack/react-table'],
  } } } },
})
