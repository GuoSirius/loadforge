// Build only the CLI bundle (dist/cli.bundle.cjs) without producing the SEA
// single executable. Used by `prepublishOnly` so the npm tarball ships a
// runnable CLI entry without the heavy Node-binary copy + postject step.

import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
mkdirSync('dist', { recursive: true });

execSync(
  'npx esbuild src/cli.js --bundle --platform=node --format=cjs --target=node24 ' +
    '--external:playwright --external:playwright-core --external:chromium-bidi ' +
    '--banner:js="#!/usr/bin/env node" --outfile=dist/cli.bundle.cjs',
  { stdio: 'inherit' }
);
console.log('Built CLI bundle: dist/cli.bundle.cjs');
