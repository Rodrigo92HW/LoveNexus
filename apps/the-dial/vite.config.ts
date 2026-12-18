import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './', // works from any static host sub-path
  build: { outDir: '../../dist/the-dial', emptyOutDir: true }, // one site, one folder per app
  resolve: { tsconfigPaths: true }, // @shared/* → LoveNexus/shared
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Oppenheimer Labs — The Dial',
        short_name: 'The Dial',
        description: 'Jessica Oppenheimer — The Dial companion for PTA3',
        theme_color: '#0b090c',
        background_color: '#0b090c',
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
