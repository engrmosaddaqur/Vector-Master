import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({ command }) => {
  return {
    base: command === 'build' ? './' : '/',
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
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
        module: path.resolve(import.meta.dirname, 'src/shims/nodeModuleShim.ts'),
      },
    },
    optimizeDeps: {
      exclude: ['harfbuzzjs'],
    },
    worker: {
      format: 'es',
    },
    build: {
      target: 'esnext',
      chunkSizeWarningLimit: 1800,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (id.includes('pdfjs-dist')) return 'vendor-pdfjs';
              if (id.includes('pdf-lib') || id.includes('@pdf-lib')) return 'vendor-pdflib';
              if (id.includes('jspdf')) return 'vendor-jspdf';
              if (id.includes('canvg') || id.includes('rgbcolor') || id.includes('stackblur')) return 'vendor-canvg';
              if (id.includes('html2canvas')) return 'vendor-html2canvas';
              if (id.includes('opentype.js') || id.includes('harfbuzzjs')) return 'vendor-fonts';
              if (id.includes('lucide-react')) return 'vendor-icons';
              if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion';
              if (id.includes('fflate') || id.includes('qrcode')) return 'vendor-utils';
              if (id.includes('/react/') || id.includes('/react-dom/')) return 'vendor-react';
            }
            if (id.includes('/src/presets/templatesData')) return 'chunk-templates';
            if (id.includes('/src/export/pdfLibWriter') || id.includes('/src/export/pdfExporter')) {
              return 'chunk-export-pdf';
            }
            if (id.includes('/src/export/rasterExporter')) {
              return 'chunk-export-raster';
            }
            if (id.includes('/src/export/exportWriters') || id.includes('/src/export/svgExporter') || id.includes('/src/export/sceneCompiler')) {
              return 'chunk-export-writers';
            }
            if (id.includes('/src/export/exportEngine')) {
              return 'chunk-export-engine';
            }
            if (
              id.includes('/src/import/fileImporter') ||
              id.includes('/src/engine/svgInteropValidator')
            ) {
              return 'chunk-file-importers';
            }
            if (
              id.includes('/src/engine/imageTraceEngine') ||
              id.includes('/src/engine/qrEngine')
            ) {
              return 'chunk-trace-qr';
            }
            if (id.includes('/src/panels/AiAssistantPanel')) {
              return 'chunk-ai-panel';
            }
            if (id.includes('/src/panels/IllustratorPanels')) {
              return 'chunk-panels-illustrator';
            }
            if (id.includes('/src/panels/AdvancedPanels')) {
              return 'chunk-panels-advanced';
            }
            if (id.includes('/src/panels/CoreDesignPanels')) {
              return 'chunk-panels-core';
            }
            if (
              id.includes('/src/components/OpenFileDialog') ||
              id.includes('/src/components/SaveFileDialog') ||
              id.includes('/src/components/OpenFilePreviewPane') ||
              id.includes('/src/components/FileBrowserToolbar') ||
              id.includes('/src/components/FileBrowserListView') ||
              id.includes('/src/hooks/useFileBrowserState') ||
              id.includes('/src/storage/openFilePreview') ||
              id.includes('/src/storage/recentFoldersStore')
            ) {
              return 'chunk-file-browser';
            }
            if (id.includes('/src/components/StartWorkspace')) {
              return 'chunk-start-workspace';
            }
            if (
              id.includes('/src/components/CommandPaletteModal') ||
              id.includes('/src/components/PreferencesDialog') ||
              id.includes('/src/components/CrashRecoveryDialog') ||
              id.includes('/src/components/WorkspaceWindowManagerModal') ||
              id.includes('/src/components/KeyboardShortcutManagerModal') ||
              id.includes('/src/components/SoftProofPanelModal') ||
              id.includes('/src/components/StudioModals')
            ) {
              return 'chunk-dialogs';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
