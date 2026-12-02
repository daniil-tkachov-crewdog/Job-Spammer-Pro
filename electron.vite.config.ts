// Build config for electron-vite: compiles the Electron main process (src/app/main.ts),
// the preload bridge (src/app/preload.ts) and the React UI (src/ui).
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const r = (p: string) => resolve(__dirname, p)

export default defineConfig({
  main: {
    build: { outDir: r('out/main'), lib: { entry: r('src/app/main.ts') } }
  },
  preload: {
    build: { outDir: r('out/preload'), lib: { entry: r('src/app/preload.ts') } }
  },
  renderer: {
    root: r('src/ui'),
    plugins: [react(), tailwindcss()],
    build: { outDir: r('out/renderer'), rollupOptions: { input: r('src/ui/index.html') } }
  }
})
