import { bindings, defineConfig, triggers } from 'cf/config';

export default defineConfig(({ mode }) => ({
  worker: {
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    compatibilityDate: '2026-11-01',
    compatibilityFlags: ['nodejs_compat'],
    domains: ['app.hampset.co.uk'],
    entrypoint: 'worker/index.ts',
    env: {
      APP_URL: bindings.text(
        mode === 'development' ? 'http://localhost:5174' : 'https://app.hampset.co.uk',
      ),
      BETTER_AUTH_SECRET: bindings.secret(),
      DB: bindings.d1({
        id: 'cd35627b-89fe-42e6-b524-08d45bb66302',
        name: 'hampset',
      }),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
    },
    name: 'hampset-app',
    observability: {
      enabled: true,
    },
    previewUrls: false,
    triggers: [
      triggers.scheduled({
        schedule: '0 3 * * *',
      }),
      triggers.scheduled({
        schedule: '0 8 * * *',
      }),
      triggers.scheduled({
        schedule: '0 9 * * *',
      }),
    ],
    workersDev: false,
  },
}));
