import { Miniflare } from 'miniflare';
import { fileURLToPath } from 'node:url';

import cloudflareConfig from '../cloudflare.config.ts';

const preview = new Miniflare({
  host: '127.0.0.1',
  port: 8788,
  workers: [
    {
      config: {
        ...cloudflareConfig.worker,
        assets: {
          ...cloudflareConfig.worker.assets,
          directory: fileURLToPath(new URL('../build/client/', import.meta.url)),
          hasUserWorker: false,
        },
        // Miniflare needs a module even when its asset router handles every request.
        manifest: {
          mainModule: 'preview.js',
          modules: { 'preview.js': { contents: 'export default {};', type: 'esm' } },
        },
      },
    },
  ],
});

console.log(`Public site preview at ${await preview.ready}`);
