import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['atom.svg'],
      manifest: {
        id: './', scope: './', start_url: './', display: 'standalone',
        name: 'Curiosity Academy', short_name: 'Curiosity', description: 'Never stop wondering.',
        background_color: '#111827', theme_color: '#111827',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: { cacheId: 'curiosity-academy', cleanupOutdatedCaches: true, globPatterns: ['**/*.{js,css,html,svg,png}'] },
    }),
  ],
})
