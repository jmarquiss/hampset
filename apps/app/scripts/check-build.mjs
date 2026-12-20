import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = fileURLToPath(new URL('../.cloudflare/output/v1/', import.meta.url));
if (!existsSync(join(output, 'config.json')))
  throw new Error('Cloudflare build output is missing.');

function* javascriptFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* javascriptFiles(path);
    else if (entry.isFile() && entry.name.endsWith('.js')) yield path;
  }
}

const devSignInMarker = /dev\/sign-in|test\.member@localhost|test-utils/;
const files = [...javascriptFiles(output)];
if (!files.length) throw new Error('Cloudflare build output contains no JavaScript.');
for (const file of files) {
  if (devSignInMarker.test(readFileSync(file, 'utf8'))) {
    throw new Error(`The dev-only sign-in leaked into the production build: ${file}`);
  }
}
