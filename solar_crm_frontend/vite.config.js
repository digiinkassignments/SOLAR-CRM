import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

export default defineConfig({
  plugins: [react(), {
    name: 'solar-crm-pwa-version',
    apply: 'build',
    closeBundle() {
      const worker = new URL('./dist/sw.js', import.meta.url)
      const version = createHash('sha256').update(readFileSync(new URL('./dist/index.html', import.meta.url))).update(readFileSync(worker)).update(readFileSync(new URL('./dist/offline.html', import.meta.url))).digest('hex').slice(0, 16)
      writeFileSync(worker, readFileSync(worker, 'utf8').replace('solar-crm-public-v1', `solar-crm-public-${version}`))
    },
  }],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['test.solarcrm.local', 'localhost'],
    proxy: {
      '/uploads': {
        target: 'https://diassignments.digiinksolutions.com',
        changeOrigin: true,
        secure: false,
      },
      '/api': {
        target: 'https://diassignments.digiinksolutions.com',
        changeOrigin: true,
        secure: false,
      },
    },
  },
})
