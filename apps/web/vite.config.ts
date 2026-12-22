import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// data/build/web is made by `npm run setup` and served as static files.
export default defineConfig({
  base: './', // relative paths, so the site works under /same-sun/ or anywhere else
  plugins: [react()],
  publicDir: fileURLToPath(new URL('../../data/build/web', import.meta.url)),
})
