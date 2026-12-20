import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Cloudflare reads .dev.vars from the app directory. Load shared public URLs separately.
  const { VITE_APP_URL, VITE_SITE_URL } = loadEnv(mode, '../..');
  return {
    define: {
      'import.meta.env.VITE_APP_URL': JSON.stringify(VITE_APP_URL),
      'import.meta.env.VITE_SITE_URL': JSON.stringify(VITE_SITE_URL),
    },
    // The admin app persists to the same folder, so both share one local D1 database.
    plugins: [
      react(),
      tailwindcss(),
      cloudflare({ inspectorPort: 9230, persistState: { path: '../../.wrangler/state' } }),
    ],
    server: { port: 5174, strictPort: true },
  };
});
