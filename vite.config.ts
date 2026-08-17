import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

const versionTag =
  process.env.VITE_PWA_VERSION ??
  process.env.NABAT_APP_VERSION ??
  `v0.0.0-dev-${Math.floor(Date.now() / 86400000)}`

export default defineConfig({
  plugins: [
    react({
      fastRefresh: false,
    } as any),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'robots.txt', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        scope: '/',
        name: process.env.VITE_PWA_APP_NAME ?? 'Nabat SaaS',
        short_name: process.env.VITE_PWA_SHORT_NAME ?? 'Nabat',
        description:
          process.env.VITE_PWA_DESCRIPTION ??
          'Nabat Plants, Pots and Garden Care SaaS — Qatar',
        theme_color: process.env.VITE_PWA_THEME_COLOR ?? '#1E784B',
        background_color: process.env.VITE_PWA_BG_COLOR ?? '#ffffff',
        start_url: process.env.VITE_PWA_START_URL ?? '/',
        display: (process.env.VITE_PWA_DISPLAY as
          | 'standalone'
          | 'fullscreen'
          | 'minimal-ui'
          | 'browser') ?? 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'landscape',
        lang: 'en',
        icons: [
          {
            src: '/pwa/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,jpg,jpeg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [/^\//],
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/auth\//,
          /^\/static\//,
          /^\/media\//,
          /^\/admin/,
          /^\/swagger/,
          /^\/__vite_ping/,
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.hostname !== location.hostname ||
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/auth/'),
            handler: 'NetworkOnly',
            method: 'GET',
            options: {
              cacheName: 'nabat-network-only',
              plugins: [],
            },
          },
          {
            urlPattern: ({ url }) =>
              url.hostname !== location.hostname ||
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/auth/'),
            handler: 'NetworkOnly',
            method: 'POST',
            options: {
              cacheName: 'nabat-network-only-post',
              plugins: [],
            },
          },
          {
            urlPattern: /\/assets\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'nabat-assets',
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 14,
              },
            },
          },
        ],
      },
      selfDestroying: false,
      useCredentials: false,
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  define: {
    __NABAT_APP_VERSION__: JSON.stringify(versionTag),
  },
  server: {
    port: 5190,
    strictPort: true,
    hmr: false,
  },
  preview: {
    host: "0.0.0.0",
    port: Number(process.env.PORT) || 4173,
    allowedHosts: [
      "nabat-saas-frontend-production.up.railway.app",
      "saas.nabat.online",
    ],
  },
})
