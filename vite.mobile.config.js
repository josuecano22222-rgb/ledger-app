import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs'

const outDir = resolve(__dirname, 'dist/mobile')
const rendererRoot = resolve(__dirname, 'src/renderer')

mkdirSync(resolve(__dirname, 'public'), { recursive: true })
try {
  copyFileSync(
    resolve(__dirname, 'node_modules/sql.js/dist/sql-wasm-browser.wasm'),
    resolve(__dirname, 'public/sql-wasm-browser.wasm')
  )
} catch {
  // sql.js may not be installed yet.
}

function mobileHtmlEntry() {
  const htmlPath = resolve(rendererRoot, 'index.html')
  const mobileHtmlPath = resolve(rendererRoot, 'index.mobile.html')
  const html = readFileSync(htmlPath, 'utf8').replace(
    './src/app/main.jsx',
    './src/app/main.mobile.jsx'
  )
  writeFileSync(mobileHtmlPath, html)
  return mobileHtmlPath
}

function copyMobileIndex() {
  return {
    name: 'copy-mobile-index',
    closeBundle() {
      const src = resolve(outDir, 'index.mobile.html')
      const dest = resolve(outDir, 'index.html')
      if (existsSync(src)) {
        copyFileSync(src, dest)
      }
    }
  }
}

export default defineConfig({
  root: rendererRoot,
  base: './',
  publicDir: resolve(__dirname, 'public'),
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: mobileHtmlEntry(),
      output: {
        manualChunks(id) {
          if (id.includes('recharts')) return 'recharts'
          if (id.includes('exceljs') || id.includes('xlsx')) return 'excel'
          if (id.includes('jspdf')) return 'pdf'
          if (id.includes('sql.js')) return 'sqljs'
          if (id.includes('node_modules')) return 'vendor'
        }
      }
    }
  },
  resolve: {
    alias: {
      '@renderer': resolve(__dirname, 'src/renderer/src'),
      '@shared': resolve(__dirname, 'src/shared'),
      '@core': resolve(__dirname, 'src/core'),
      '@platform': resolve(__dirname, 'src/platform')
    }
  },
  plugins: [react(), copyMobileIndex()],
  optimizeDeps: {
    exclude: ['sql.js']
  },
  define: {
    global: 'globalThis'
  }
})
