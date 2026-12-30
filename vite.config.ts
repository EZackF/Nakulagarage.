import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'BASE_URL');
  const defaultOrigin = 'https://nakulagarage-ezackfs-projects.vercel.app';
  const origin = new URL(process.env.BASE_URL || env.BASE_URL || defaultOrigin).origin;
  return {
    plugins: [react(), tailwindcss(), {
      name: 'storefront-origin',
      transformIndexHtml: (html: string) => html.replaceAll(defaultOrigin, origin),
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-motion': ['motion', 'lenis'],
            'vendor-charts': ['recharts'],
          },
        },
      },
    },
    server: {
      host: '127.0.0.1',
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
