import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const rootDir = import.meta.dirname;

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    optimizeDeps: {
      // Restrict dev dependency scan strictly to the Web entry so Vite does not
      // traverse heybox-miniapp/src/MiniApp.tsx (which uses @oni-src/* aliases).
      entries: ['index.html'],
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
                name: 'data-core-catalog',
                test: /shared[\\/]runtime[\\/]core-catalog\.json$/,
                priority: 20,
              },
              {
                name: 'data-graph-pack',
                test: /shared[\\/]runtime[\\/]graph-pack\.json$/,
                priority: 20,
              },
              {
                name: 'pack-industrial-rev',
                test: /shared[\\/]runtime[\\/]packs[\\/]industrial_rev\.pack\.json$/,
                priority: 20,
              },
              {
                name: 'data-icons-index',
                test: /shared[\\/]icons-index\.json$/,
                priority: 20,
              },
              {
                name: 'blueprint-studio',
                test: /(?:shared[\\/]runtime[\\/]bp-atlas-map\.json$|src[\\/](?:data[\\/]blueprint|utils[\\/]blueprint|components[\\/]blueprint|components[\\/]BlueprintDesignerModule|components[\\/]mobile[\\/]MobileBlueprintView))/,
                priority: 18,
              },
            ],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch:
        process.env.DISABLE_HMR === 'true'
          ? null
          : {
              ignored: [
                '**/heybox-miniapp/**',
                '**/oni-mod/**',
                '**/scratch/**',
                '**/android/**',
              ],
            },
      // Pre-transform lazy tab modules in background on dev startup so tab switching is instant
      warmup: {
        clientFiles: [
          './src/components/WikiGraphModule.tsx',
          './src/components/ProductionPlannerModule.tsx',
          './src/components/BlueprintDesignerModule.tsx',
          './src/components/RanchingModule.tsx',
          './src/components/GeyserCalculatorModule.tsx',
          './src/components/NuclearPowerModule.tsx',
          './src/components/MaterialLoopModule.tsx',
          './src/components/MaterialReferenceModule.tsx',
          './src/components/ExportImportModal.tsx',
          './src/components/mobile/MobileWorkspace.tsx',
        ],
      },
    },
  };
});
