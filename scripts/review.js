// Lightweight automated code review gate.
//
// Runs as the first step of `npm run release` and as a CI job on every push to
// the main branch. It performs cheap but meaningful static checks and runs the
// test suite; it exits non-zero on any error so the caller can abort.
//
// This is NOT a substitute for human review — it catches the obvious breakages
// (syntax errors, leftover debug statements, failing tests) before they ship.

import { execSync } from 'node:child_process';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const errors = [];
const warnings = [];

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const f of entries) {
    const p = join(dir, f);
    let s;
    try {
      s = statSync(p);
    } catch {
      continue;
    }
    if (s.isDirectory()) {
      if (f === 'node_modules' || f === 'dist' || f === '.git') continue;
      walk(p);
    } else if (f.endsWith('.js')) {
      reviewFile(p);
    }
  }
}

function reviewFile(p) {
  const code = readFileSync(p, 'utf8');
  try {
    execSync(`node --check "${p}"`, { stdio: 'pipe' });
  } catch {
    errors.push(`${p}: syntax error`);
    return;
  }
  // The linter's own source legitimately contains the patterns it scans for
  // (e.g. the eval() detector and the TODO/FIXME warning message). Skip the
  // pattern scan on this file to avoid self-flagging; syntax is still checked.
  if (p.split(/[\\/]/).pop() === 'review.js') return;
  const lines = code.split('\n');
  lines.forEach((ln, i) => {
    const n = i + 1;
    if (/\bdebugger\s*;/.test(ln)) errors.push(`${p}:${n} debugger statement`);
    if (/\beval\s*\(/.test(ln)) errors.push(`${p}:${n} eval() usage`);
    if (/(^|\W)(TODO|FIXME|XXX)(\W|$)/.test(ln)) warnings.push(`${p}:${n} leftover TODO/FIXME/XXX`);
  });
}

console.log('== loadforge code review ==');
console.log('[1/2] Static checks (src, scripts)...');
walk(join(ROOT, 'src'));
walk(join(ROOT, 'scripts'));
console.log(`  ${errors.length} error(s), ${warnings.length} warning(s)`);

console.log('[2/2] Running test suite...');
try {
  execSync('npm test', { stdio: 'inherit' });
} catch {
  errors.push('test suite failed');
}

if (warnings.length) {
  console.log('\nWarnings:');
  warnings.forEach((w) => console.log('  - ' + w));
}

if (errors.length) {
  console.log('\nFAILED — review errors:');
  errors.forEach((e) => console.log('  - ' + e));
  process.exit(1);
}

console.log('\nOK — code review passed.');
