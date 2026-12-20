import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    compatibilityDate: '2026-11-01',
    // The custom domain must be protected by a Cloudflare Access application.
    domains: ['admin.hampset.co.uk'],
    entrypoint: 'worker/index.ts',
    env: {
      ACCESS_AUD: bindings.text('51c6517aa7d1a538bab06225ac151d601368d11040508e1f56e81ee9c1610c41'),
      ACCESS_TEAM_DOMAIN: bindings.text('https://hampset.cloudflareaccess.com'),
      DB: bindings.d1({
        id: 'cd35627b-89fe-42e6-b524-08d45bb66302',
        name: 'hampset',
      }),
    },
    name: 'hampset-admin',
    observability: {
      enabled: true,
    },
    previewUrls: false,
    workersDev: false,
  },
});
