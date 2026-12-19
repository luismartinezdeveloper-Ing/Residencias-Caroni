import { editorial } from './scripts/editorial';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Solo la llave pública del navegador (restringida por HTTP referrer en Google Cloud).
  // Nunca usar GOOGLE_MAPS_API_KEY aquí: es la llave del servidor y quedaría incrustada en el bundle.
  const viteEnv = loadEnv(mode, process.cwd(), 'VITE_');
  const googleMapsApiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY || viteEnv.VITE_GOOGLE_MAPS_API_KEY || '';

  return {
    plugins: [react(), tailwindcss(), editorial()],
    define: {
      'import.meta.env.VITE_GOOGLE_MAPS_API_KEY': JSON.stringify(googleMapsApiKey),
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-intl',
        'motion/react',
        'lucide-react',
        '@sentry/react',
        '@vis.gl/react-google-maps',
        '@vis.gl/react-google-maps/3d',
        'three',
        'three/addons/postprocessing/EffectComposer.js',
        'three/addons/postprocessing/GTAOPass.js',
        'three/addons/postprocessing/OutputPass.js',
        'three/addons/postprocessing/RenderPass.js',
        'three/examples/jsm/exporters/KTX2Exporter.js',
        'three/examples/jsm/loaders/DRACOLoader.js',
        'three/examples/jsm/loaders/GLTFLoader.js',
        'three/examples/jsm/loaders/HDRLoader.js',
        'three/examples/jsm/loaders/KTX2Loader.js',
      ],
    },
    build: {
      // server.ts sirve public/ directamente en Cloud Run; en Vercel (VERCEL=1) se copia public/ dentro de dist/
      copyPublicDir: process.env.COPY_PUBLIC_DIR === 'true' || process.env.VERCEL === '1',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // El post-proceso (GTAO) sólo se usa en escritorio con GPU real: queda en su propio
            // chunk diferido (hqRender) en lugar de viajar con el núcleo de Three.js a todos.
            if (
              id.includes('node_modules/three/') &&
              !id.includes('/examples/jsm/postprocessing/') &&
              !id.includes('/examples/jsm/shaders/') &&
              !id.includes('/examples/jsm/math/')
            ) {
              return 'three-vendor';
            }
            if (id.includes('node_modules/@vis.gl/react-google-maps/')) return 'maps-vendor';
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/motion/') || id.includes('node_modules/framer-motion/')) {
              return 'motion-vendor';
            }
            if (id.includes('node_modules/lucide-react/')) return 'icons-vendor';
          },
        },
      },
      chunkSizeWarningLimit: 750,
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
