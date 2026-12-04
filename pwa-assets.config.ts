/**
 * Icônes de l'application, tirées de `public/icon.svg` (dessin maison) :
 * `npm run icons` régénère les PNG et le favicon, à commiter avec le dessin.
 */
import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

/** Le fond du dessin : sur fond plein (masquable, Apple), l'icône remplit tout le carré. */
const background = '#3b2414';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background } },
  },
  images: ['public/icon.svg'],
});
