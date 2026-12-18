import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './', // works from any static host sub-path
  build: { outDir: '../../dist/spidey', emptyOutDir: true }, // one site, one folder per app
  resolve: { tsconfigPaths: true }, // @shared/* → LoveNexus/shared
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Spider-Man — Stones',
        short_name: 'Spidey',
        description: 'Spider-Man — Stones System companion for PTA3',
        theme_color: '#0a0b0d',
        background_color: '#0a0b0d',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'] }, // fonts must work offline
    }),
  ],
  test: { include: ['src/**/*.test.{ts,tsx}'] },
})
