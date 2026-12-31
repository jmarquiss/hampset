import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

import cloudflareConfig from './cloudflare.config.ts';

const { worker } = cloudflareConfig({ isPreview: false, mode: 'test' });

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      config: true,
      miniflare: {
        bindings: {
          APP_URL: 'http://localhost:5174',
          BETTER_AUTH_SECRET: 'test-secret-that-is-at-least-32-characters-long',
          GOOGLE_CLIENT_ID: 'test-client-id',
          GOOGLE_CLIENT_SECRET: 'test-client-secret',
          RESEND_API_KEY: 'test-resend-key',
          TEST_CRONS: worker.triggers.map(({ schedule }) => schedule),
          TEST_MIGRATIONS: await readD1Migrations('../../packages/db/drizzle'),
        },
      },
    }),
  ],
  test: { setupFiles: ['./test/setup.ts'] },
}));
