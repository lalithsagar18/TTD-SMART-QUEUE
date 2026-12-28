import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    // the backend, when the two are run separately during development
    proxy: { '/api': { target: 'http://127.0.0.1:8000', ws: true } }
  }
})
