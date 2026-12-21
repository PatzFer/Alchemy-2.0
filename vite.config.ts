import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg'],
        manifest: {
          id: '/',
          name: 'P & M Alchemy',
          short_name: 'Alchemy',
          description: 'Een persoonlijke werkruimte voor Privé en Mariluna: planning, ideeën, welzijn, maaltijden en Jarvis.',
          theme_color: '#171916',
          background_color: '#171916',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/icon.svg',
              sizes: '192x192 512x512',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
          // Long-press the Alchemy icon on the home screen to jump straight in.
          // Android: in de Renpho-app "Delen → Alchemy" voor een screenshot of export.
          share_target: {
            action: '/share-target',
            method: 'POST',
            enctype: 'multipart/form-data',
            params: {
              title: 'title',
              text: 'text',
              files: [{ name: 'files', accept: ['image/*', 'text/csv', '.csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'text/plain'] }],
            },
          },
          shortcuts: [
            { name: 'Braindump', short_name: 'Braindump', url: '/?open=braindump', icons: [{ src: '/icon.svg', sizes: '192x192', type: 'image/svg+xml' }] },
            { name: 'Vandaag', short_name: 'Vandaag', url: '/?open=vandaag', icons: [{ src: '/icon.svg', sizes: '192x192', type: 'image/svg+xml' }] },
            { name: 'Instellingen', short_name: 'Instellingen', url: '/?open=instellingen', icons: [{ src: '/icon.svg', sizes: '192x192', type: 'image/svg+xml' }] },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          // Phone notifications: show pushes and open the app on tap.
          importScripts: ['/push-handler.js', '/share-handler.js'],
        },
        devOptions: {
          enabled: true,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
