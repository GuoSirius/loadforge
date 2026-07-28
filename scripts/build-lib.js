// Build the dual-format library entry points (ESM + CJS) so the package can be
// consumed from both `import` and `require`.
//
// The CLI / SEA binary is built separately by build-sea.js (it must stay CJS
// for Node's Single Executable Applications feature). This script only bundles
// the pure building-block API from src/index.js.

import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
mkdirSync('dist', { recursive: true });

const base =
  'src/index.js --bundle --platform=node --target=node24 ' +
  '--external:playwright --external:playwright-core --external:chromium-bidi';

console.log('$ building ESM entry -> dist/index.mjs');
execSync(`npx esbuild ${base} --format=esm --outfile=dist/index.mjs`, { stdio: 'inherit' });

console.log('$ building CJS entry -> dist/index.cjs');
execSync(`npx esbuild ${base} --format=cjs --outfile=dist/index.cjs`, { stdio: 'inherit' });

console.log('Built library bundles: dist/index.mjs, dist/index.cjs');
