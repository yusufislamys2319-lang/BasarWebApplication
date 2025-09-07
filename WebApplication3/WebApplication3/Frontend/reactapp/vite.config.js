import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Backend API yolun /api ile başlıyorsa direkt böyle
      '/api': {
        target: 'https://localhost:7065', // ← Swagger’da gördüğün KENDİ backend adresin/portu
        changeOrigin: true,
        secure: false, // dev sertifikasını önemseme
      },
    },
  },
})
