import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// as fontes vêm em dois formatos; o antigo (.woff) não é necessário em nenhum aparelho suportado
const soWoff2 = { name: 'so-woff2', enforce: 'pre', transform: (code, id) => (id.includes('@fontsource') && id.endsWith('.css') ? code.replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, '') : null) }
export default defineConfig({
  base: './',
  plugins: [soWoff2, react()],
  build: { chunkSizeWarningLimit: 2500 },
})
