import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

const gradle = readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8')
const appVersion = gradle.match(/versionName "(.+)"/)[1]

export default defineConfig(({ mode }) => ({
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  plugins: [
    vue(),
    VitePWA({
      // L'app Android embarque ses fichiers : un cache de plus servirait d'anciennes versions
      disable: mode === 'android',
      registerType: 'autoUpdate',
      includeAssets: ['logo.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2}'],
        // Chargé par le service worker lui-même, donc hors du cache
        globIgnores: ['push-sw.js'],
        importScripts: ['push-sw.js']
      },
      manifest: {
        name: 'EasyFit',
        short_name: 'EasyFit',
        description: 'Suivi de musculation et de cardio',
        theme_color: '#4338ca',
        background_color: '#ffffff',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      }
    })
  ]
}))
