import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // @resvg/resvg-js é só dos testes (binário nativo do Node): o pré-empacotamento do modo dev não deve tocá-lo.
  optimizeDeps: { entries: ['index.html'], exclude: ['@resvg/resvg-js'] },
  build: { outDir: 'dist' }
})
