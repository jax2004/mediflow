import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // send /api calls to backend in dev (no CORS problem)
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})