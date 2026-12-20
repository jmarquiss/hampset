import { bindings, defineConfig, triggers } from 'cf/config';

/**
 * Secret-like files were detected but not read or migrated: .dev.vars, .dev.vars.example, dist\hampset_app\.dev.vars. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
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
      APP_URL: bindings.text('https://app.hampset.co.uk'),
      DB: bindings.d1({
        id: 'cd35627b-89fe-42e6-b524-08d45bb66302',
        name: 'hampset',
      }),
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
    ],
    workersDev: false,
  },
});
