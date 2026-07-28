// Build a cross-platform single executable using Node's official
// Single Executable Applications (SEA) feature.
//
// Steps: 1) bundle with esbuild, 2) create the SEA blob, 3) copy the node
// binary, 4) inject the blob with postject.

import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { platform, arch } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

function run(cmd) {
  // Force the `node` used to build the SEA blob to be the SAME binary we copy
  // below, so the blob format always matches the embedded runtime (avoids the
  // "format_value <= kModule" assertion when PATH `node` differs in version).
  // Only the command's leading `node` is swapped (not e.g. esbuild --platform=node).
  const fixed = cmd.replace(/^node\b/, process.execPath);
  console.log('$ ' + fixed);
  execSync(fixed, { stdio: 'inherit' });
}

mkdirSync('dist', { recursive: true });

// 1. bundle everything into one ESM file (keeps zero runtime deps inline).
// Playwright stays external: it is optional, loaded at runtime via dynamic
// import, and should be installed separately for --browser mode.
run(
  'npx esbuild src/cli.js --bundle --platform=node --format=cjs --target=node24 ' +
    '--external:playwright --external:playwright-core --external:chromium-bidi ' +
    '--banner:js="#!/usr/bin/env node" --outfile=dist/cli.bundle.cjs'
);

// 2. create the SEA blob from the bundle
run('node --experimental-sea-config sea-config.json');

// 3. copy the current node binary as the executable base
const binExt = platform() === 'win32' ? '.exe' : '';
const outName = `loadforge-${platform()}-${arch()}${binExt}`;
const outPath = join('dist', outName);
copyFileSync(process.execPath, outPath);

// macOS ships a signed node; postject requires it unsigned first
if (platform() === 'darwin') {
  run(`codesign --remove-signature ${outPath}`);
}

// 4. inject the blob
run(
  `npx postject ${outPath} NODE_SEA_BLOB dist/sea-prep.blob ` +
    `--sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2 --overwrite`
);

// re-sign on macOS if an identity is available (ad-hoc ok for local use)
if (platform() === 'darwin') {
  run(`codesign --force --sign - ${outPath}`);
}

console.log('Built executable:', outPath);
