import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// El build se publica en la raíz del repositorio: así la integración Git de Hostinger
// despliega el sitio listo (index.html + assets/ + api/) sin pasos extra.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '..',
    emptyOutDir: false,
    assetsDir: 'assets',
    chunkSizeWarningLimit: 1600,
  },
  server: {
    proxy: {
      '/api': 'http://localhost:8000',
      '/uploads': 'http://localhost:8000',
    },
  },
})
