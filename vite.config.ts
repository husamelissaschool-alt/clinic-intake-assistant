// Build settings for Vite, which serves the page while you develop and bundles it for `npm run build`.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // While developing, the page comes from Vite on port 5173 and every request whose path starts
    // with /api is forwarded to our own server on port 8787 (server/index.ts). The page can call
    // fetch('/api/patients') and never needs to know where the server runs.
    proxy: { '/api': 'http://localhost:8787' },
  },
})
