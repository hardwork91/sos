import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages sirve el sitio desde /docs bajo la ruta del repositorio (/sos/).
// - base: ruta pública en Pages.
// - build.outDir: 'docs' para que el build quede listo para publicar.
export default defineConfig({
  base: '/sos/',
  plugins: [react()],
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
})
