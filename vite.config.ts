import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

/** Le site est publié sur GitHub Pages, sous https://<compte>.github.io/midi-pile/. */
const PAGES_BASE = '/midi-pile/';

export default defineConfig(({ command, isPreview }) => ({
  // En développement, le jeu reste à la racine ; le build et sa prévisualisation sont sous /midi-pile/.
  base: command === 'build' || isPreview === true ? PAGES_BASE : '/',
  plugins: [
    react(),
    VitePWA({
      // Nouvelle version : installée en arrière-plan, utilisée au prochain lancement (pas de
      // rechargement en pleine partie).
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['favicon.ico', 'icon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Midi pile',
        short_name: 'Midi pile',
        description: 'Jeu de cartes western pour téléphone, avec des mini-jeux tactiles.',
        lang: 'fr',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f3e3c3',
        theme_color: '#3b2414',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tout le jeu solo est mis en cache : il marche hors connexion.
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    // Les tests de parties aléatoires complètes prennent plusieurs secondes sur les machines de
    // GitHub Actions (5,5 s pour 40 parties à 6 joueurs), plus lentes qu'un poste de travail.
    testTimeout: 30_000,
  },
}));
