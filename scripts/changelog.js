// Generate a changelog from git history since the last tag.
//
//   node scripts/changelog.js                  # update CHANGELOG.md (cumulative)
//   node scripts/changelog.js --release-notes  # also write dist/RELEASE_NOTES.md
//   node scripts/changelog.js --released       # force the "vX.Y.Z" heading
//   node scripts/changelog.js --since <tag>    # only commits after <tag>
//
// Commits are grouped by Conventional Commits type. The heading is "v<version>"
// when the current version is not yet tagged (a pending release) and
// "Unreleased" when the current version already has a tag (accumulating the
// next release). Already-released version blocks are preserved; placeholder /
// Unreleased blocks are replaced on each run, so re-running is idempotent and
// never produces duplicate version entries.

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const argv = process.argv.slice(2);
const RELEASE_NOTES = argv.includes('--release-notes');
const RELEASED = argv.includes('--released');
const sinceIdx = argv.indexOf('--since');
const sinceTag = sinceIdx >= 0 ? argv[sinceIdx + 1] : null;
const today = new Date().toISOString().slice(0, 10);

function git(cmd) {
  try {
    // Discard stderr at the Node level (cross-platform): avoids leaking
    // "fatal: No names found" / Windows shell redirection noise.
    return execSync(`git ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

// current version from package.json
let version = '0.0.0';
try {
  version = JSON.parse(readFileSync('package.json', 'utf8')).version;
} catch {}

const lastTag = git('describe --tags --abbrev=0');
const range = sinceTag ? `${sinceTag}..HEAD` : lastTag ? `${lastTag}..HEAD` : '';
const log = range ? git(`log ${range} --pretty=format:%s`) : git('log --pretty=format:%s');
const lines = log ? log.split('\n').map((s) => s.trim()).filter(Boolean) : [];

const GROUPS = {
  feat: 'Features',
  fix: 'Bug Fixes',
  perf: 'Performance',
  refactor: 'Refactoring',
  docs: 'Documentation',
  test: 'Tests',
  chore: 'Chores',
  build: 'Build',
  ci: 'CI',
};
const items = { feat: [], fix: [], perf: [], refactor: [], docs: [], test: [], chore: [], build: [], ci: [] };
const other = [];

for (const l of lines) {
  const m = /^(\w+)(\([^)]*\))?!?:\s*(.*)$/.exec(l);
  const body = m ? (m[3].trim() || l) : l;
  if (m && items[m[1]]) items[m[1]].push(body);
  else other.push(l);
}

const bullets = [];
for (const key of Object.keys(GROUPS)) {
  for (const it of items[key]) bullets.push(`- ${it}`);
}
for (const it of other) bullets.push(`- ${it}`);

if (bullets.length === 0) {
  if (RELEASE_NOTES) {
    mkdirSync('dist', { recursive: true });
    writeFileSync('dist/RELEASE_NOTES.md', 'No notable changes.\n');
    console.log('Wrote dist/RELEASE_NOTES.md (no notable changes).');
  } else {
    console.log(
      'No new commits since last tag' + (lastTag ? ` (${lastTag})` : '') + ' - changelog unchanged.'
    );
  }
  process.exit(0);
}

// Heading: pending release shows "vX.Y.Z"; an already-released version (tag
// exists) accumulates under "Unreleased" until the next bump.
const isReleased = RELEASED || lastTag === 'v' + version;
const heading = isReleased ? 'Unreleased' : 'v' + version;
const entryTitle = heading === 'Unreleased' ? 'Unreleased' : 'v' + version;

// Release-notes body (this release's changes only) for the GitHub release.
const notesBody = `## What is changed in v${version}\n\n` + bullets.join('\n') + '\n';
if (RELEASE_NOTES) {
  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/RELEASE_NOTES.md', notesBody);
  console.log('Wrote dist/RELEASE_NOTES.md');
}

// Cumulative CHANGELOG.md — preserve every past entry and PREPEND the new
// one, so nothing is ever overwritten. Re-running is idempotent: an existing
// block with the same title is replaced (not duplicated), and a pending
// "Unreleased" block is consumed when a real version is cut.
const entry = '## [' + entryTitle + '] - ' + today + '\n\n' + bullets.join('\n') + '\n';

let existing = existsSync('CHANGELOG.md') ? readFileSync('CHANGELOG.md', 'utf8') : '';

function parseChangelog(text) {
  const lines = text.split('\n');
  const header = [];
  const blocks = [];
  let cur = null;
  for (const line of lines) {
    if (line.startsWith('## [')) {
      if (cur) blocks.push(cur);
      cur = [line];
    } else if (cur) {
      cur.push(line);
    } else {
      header.push(line);
    }
  }
  if (cur) blocks.push(cur);
  return { header: header.join('\n'), blocks };
}

function blockTitle(lines) {
  const m = /^## \[([^\]]+)\]/.exec(lines[0]);
  return m ? m[1] : null;
}

const { header, blocks } = parseChangelog(existing);
const kept = blocks.filter((b) => {
  const t = blockTitle(b);
  if (t === entryTitle) return false; // replace any prior copy of this entry
  if (entryTitle.startsWith('v') && t === 'Unreleased') return false; // version consumes Unreleased
  return true;
});

const headerText = header.trim() ? header.replace(/\s+$/, '') : '# Changelog';
const out = [headerText, entry.trimEnd(), ...kept.map((b) => b.join('\n').trimEnd())].join('\n\n') + '\n';
writeFileSync('CHANGELOG.md', out);
console.log(`Updated CHANGELOG.md (${heading}).`);
