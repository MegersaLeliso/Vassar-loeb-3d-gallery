import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Three.js is one large file, loaded on demand after the page is usable.
  build: { chunkSizeWarningLimit: 1100 },
})
