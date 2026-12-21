import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  // The Car Thing runs Chrome 69: turn newer syntax into code it can run.
  build: { target: ['chrome69'] },
  esbuild: { target: 'chrome69' },
})
