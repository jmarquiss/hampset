import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    assets: {
      htmlHandling: 'drop-trailing-slash',
      notFoundHandling: '404-page',
    },
    compatibilityDate: '2026-11-01',
    domains: ['hampset.co.uk', 'www.hampset.co.uk'],
    name: 'hampset-site',
    workersDev: false,
  },
});
