import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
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
        includeAssets: [
          'favicon.ico',
          'platypi.ico',
          'platypi.icns',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'PlatyPi — Portable Defensive Companion Workspace',
          short_name: 'PlatyPi',
          description: 'Portable offline-ready defensive security OS with eight living cyber companions, real-time RF/Radar telemetry, PCAP/BLE labs, and multi-OS flash drive kits.',
          theme_color: '#090C10',
          background_color: '#090C10',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,jpeg,webp,svg,woff,woff2,json}'],
          globIgnores: ['src/assets/**'],
          navigateFallbackDenylist: [/^\/api\//, /\/releases\//, /^\/@vite\//, /^\/src\//, /^\/node_modules\//],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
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
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'react-is'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
        react: path.resolve(import.meta.dirname, 'node_modules/react'),
        'react-dom': path.resolve(import.meta.dirname, 'node_modules/react-dom'),
      },
    },
    optimizeDeps: {
      entries: [
        'index.html',
        'src/**/*.{ts,tsx}',
        '!src/**/*.test.{ts,tsx}',
        '!src/utils/apkBuilder.ts',
        '!src/utils/apkDexUsbModule.ts',
        '!src/utils/driverManagerServer.ts',
        '!src/utils/hardwareAutoSetupServer.ts',
        '!src/utils/kaliSandboxServer.ts',
        '!src/utils/linuxUsbImageBuilder.ts',
        '!src/utils/pi5DirectImageBuilder.ts',
        '!src/utils/pi5StandaloneFramework.ts',
        '!src/utils/releasePipeline.ts',
        '!src/utils/torProxyServer.ts',
        '!src/utils/userManualPdfBuilder.ts',
        '!src/utils/windowsUsbImageBuilder.ts',
        '!src/utils/zipBuilder.ts',
      ],
      holdUntilCrawlEnd: true,
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-is',
        'lucide-react',
        'pako',
        'recharts',
        'three',
        'three/addons/controls/OrbitControls.js',
        'three/addons/environments/RoomEnvironment.js',
      ],
    },
    build: {
      // Lazy-loaded vendor-three (Three.js core) is 573 kB minified (141 kB gzipped).
      // Keeping the threshold at 600 kB eliminates the false positive while still flagging regressions.
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (id.includes('/three/') || id.includes('\\three\\')) return 'vendor-three';
              if (
                id.includes('/recharts/') ||
                id.includes('\\recharts\\') ||
                id.includes('/d3-') ||
                id.includes('\\d3-') ||
                id.includes('victory-vendor')
              ) {
                return 'vendor-recharts';
              }
              if (id.includes('/lucide-react/') || id.includes('\\lucide-react\\')) return 'vendor-icons';
              if (id.includes('/pako/') || id.includes('\\pako\\')) return 'vendor-pako';
              if (
                id.includes('/react/') ||
                id.includes('\\react\\') ||
                id.includes('/react-dom/') ||
                id.includes('\\react-dom\\') ||
                id.includes('/scheduler/') ||
                id.includes('\\scheduler\\')
              ) {
                return 'vendor-react';
              }
              return undefined;
            }
            if (id.includes('/src/utils/platypiToolsAndA11y') || id.includes('\\src\\utils\\platypiToolsAndA11y')) {
              return 'catalog-tools';
            }
            if (id.includes('/src/utils/fieldOperationsEngine') || id.includes('\\src\\utils\\fieldOperationsEngine')) {
              return 'engine-field-ops';
            }
            if (id.includes('/src/utils/osintCoursesLogic') || id.includes('\\src\\utils\\osintCoursesLogic')) {
              return 'catalog-osint';
            }
            if (id.includes('/src/utils/geminiErrorLogic') || id.includes('\\src\\utils\\geminiErrorLogic')) {
              return 'gemini-response-utils';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
