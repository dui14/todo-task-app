import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// Vite config — https://vitejs.dev/config/
// Title and meta tags live directly in index.html.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // exceljs is only reached through a lazy import(). Pre-bundle it at startup, otherwise Vite
  // discovers it on the first Export click, re-optimizes, and that request fails with 504.
  optimizeDeps: { include: ['exceljs'] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    // Tauri's devUrl points at 8443: keep it fixed.
    port: parseInt(process.env.PORT || '8443'),
    strictPort: true,
    // Never watch the Rust build output (GBs): it blocks Vite's event loop and tauri dev shows a white window.
    watch: { ignored: ['**/src-tauri/**'] },
  },
  preview: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '8443'),
  },
})
