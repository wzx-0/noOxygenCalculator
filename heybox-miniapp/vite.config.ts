import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { miniappManifest } from '@heybox/hb-sdk/vite';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootSrcDir = path.resolve(__dirname, '../src');
const localSharedDataDir = path.resolve(__dirname, './src/shared-data');
const rootSharedCatalog = path.resolve(__dirname, '../shared/catalog.json');
const rootSharedIconsManifest = path.resolve(__dirname, '../shared/icons-manifest.json');

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), miniappManifest()],
  resolve: {
    alias: [
      // Route shared JSON imports to synced local copies inside heybox-miniapp (zero symlinks)
      {
        find: /^.*(?:^|[\\/])shared[\\/]catalog\.json$/,
        replacement: path.join(localSharedDataDir, 'catalog.json'),
      },
      {
        find: /^.*(?:^|[\\/])shared[\\/]icons-manifest\.json$/,
        replacement: path.join(localSharedDataDir, 'icons-manifest.json'),
      },
      {
        find: '@oni-src',
        replacement: rootSrcDir,
      },
      {
        find: '@shared-data',
        replacement: localSharedDataDir,
      },
    ],
    dedupe: ['react', 'react-dom', 'lucide-react'],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-icons',
              test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
              priority: 25,
            },
            {
              name: 'data-catalog',
              test: /(?:shared|shared-data)[\\/]catalog\.json$/,
              priority: 20,
            },
            {
              name: 'data-icons-manifest',
              test: /(?:shared|shared-data)[\\/]icons-manifest\.json$/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
  server: {
    fs: {
      allow: [path.resolve(__dirname, '..')],
    },
  },
});
