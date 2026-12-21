// Build for the desktop app (see ../desktop). Same client as the Car Thing app,
// but with the desktop stand-ins for the DeskThing packages.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const desktop = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop')
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: { alias: { '@deskthing/client': path.join(desktop, 'shim/client.ts'), '@deskthing/types': path.join(desktop, 'shim/types.ts') } },
  build: { outDir: path.join(desktop, 'build/client'), emptyOutDir: true, target: 'chrome120' },
})
