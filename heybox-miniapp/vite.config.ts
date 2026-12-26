import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { miniappManifest } from '@heybox/hb-sdk/vite';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootSrcDir = path.resolve(__dirname, '../src');
const localSharedDataDir = path.resolve(__dirname, './src/shared-data');

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), miniappManifest()],
  resolve: {
    alias: [
      // Route shared JSON imports to synced local real-file copies inside heybox-miniapp (zero symlinks)
      {
        find: /^.*(?:^|[\\/])shared[\\/]runtime[\\/]core-catalog\.json$/,
        replacement: path.join(localSharedDataDir, 'runtime', 'core-catalog.json'),
      },
      {
        find: /^.*(?:^|[\\/])shared[\\/]runtime[\\/]graph-pack\.json$/,
        replacement: path.join(localSharedDataDir, 'runtime', 'graph-pack.json'),
      },
      {
        find: /^.*(?:^|[\\/])shared[\\/]runtime[\\/]packs[\\/]industrial_rev\.pack\.json$/,
        replacement: path.join(localSharedDataDir, 'runtime', 'packs', 'industrial_rev.pack.json'),
      },
      {
        find: /^.*(?:^|[\\/])shared[\\/]runtime[\\/]bp-atlas-map\.json$/,
        replacement: path.join(localSharedDataDir, 'runtime', 'bp-atlas-map.json'),
      },
      {
        find: /^.*(?:^|[\\/])shared[\\/]icons-index\.json$/,
        replacement: path.join(localSharedDataDir, 'icons-index.json'),
      },
      // Temporarily omit built-in blueprint presets from Heybox miniapp builds
      {
        find: /^.*(?:^|[\\/])data[\\/]blueprintPresets(?:\.ts)?$/,
        replacement: path.resolve(__dirname, './src/blueprintPresetsEmpty.ts'),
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
        // Keep chunk filenames short to satisfy hb-sdk upload path length limit
        chunkFileNames: 'assets/c-[hash].js',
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
              name: 'data-core-catalog',
              test: /(?:shared|shared-data)[\\/]runtime[\\/]core-catalog\.json$/,
              priority: 20,
            },
            {
              name: 'data-graph-pack',
              test: /(?:shared|shared-data)[\\/]runtime[\\/]graph-pack\.json$/,
              priority: 20,
            },
            {
              name: 'pack-industrial-rev',
              test: /(?:shared|shared-data)[\\/]runtime[\\/]packs[\\/]industrial_rev\.pack\.json$/,
              priority: 20,
            },
            {
              name: 'data-icons-index',
              test: /(?:shared|shared-data)[\\/]icons-index\.json$/,
              priority: 20,
            },
            {
              name: 'blueprint-studio',
              test: /(?:(?:shared|shared-data)[\\/]runtime[\\/]bp-atlas-map\.json$|src[\\/](?:data[\\/]blueprint|utils[\\/]blueprint|components[\\/]blueprint|components[\\/]BlueprintDesignerModule|components[\\/]mobile[\\/]MobileBlueprintView))/,
              priority: 18,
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
