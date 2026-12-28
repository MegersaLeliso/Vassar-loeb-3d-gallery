import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { workPages } from './src/pages/workPages.tsx'

export default defineConfig({
  plugins: [react(), workPages()],
  // Three.js is one large file, loaded on demand after the page is usable.
  build: { chunkSizeWarningLimit: 1100 },
})
