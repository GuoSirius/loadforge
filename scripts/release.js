// One-click release flow, run as `npm run release`.
//
// Pipeline (each stage prints progress; push/publish output is shown live):
//   1. code review      -> abort on failure
//   2. uncommitted check-> prompt for a commit message, auto-commit if dirty
//   3. version select   -> interactive (↑/↓) default patch, shows current→target
//   4. changelog        -> update CHANGELOG.md for this release
//   5. tag              -> git tag -a vX.Y.Z
//   6. push            -> push to ALL remotes (origin + github mirror); CI builds/releases/publishes
//
// Flags for automation / CI / local testing:
//   --dry-run   show the plan + run review/changelog preview, but do NOT
//               commit/tag/push/publish
//   --bump TYPE use a specific bump (patch|minor|major|prerelease) instead of
//               the interactive selector
//   --yes       accept the default (patch) without prompting

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const DRY = process.argv.includes('--dry-run');
const YES = process.argv.includes('--yes');
const bumpArgIndex = process.argv.indexOf('--bump');
const bumpArg = bumpArgIndex >= 0 ? process.argv[bumpArgIndex + 1] : null;

function git(cmd, capture = false) {
  const out = execSync(`git ${cmd}`, {
    encoding: 'utf8',
    stdio: capture ? 'pipe' : 'inherit',
  });
  return out == null ? '' : out.trim();
}

function gitCommit(msg) {
  // stdin must be a pipe so `input` is actually fed; with stdio:'inherit'
  // git blocks forever reading the real terminal (the "reading log message
  // from standard input" hang). stdout/stderr still inherit the terminal.
  execSync('git commit -F -', { input: msg + '\n', stdio: ['pipe', 'inherit', 'inherit'] });
}

function gitTag(name, msg) {
  execSync(`git tag -a ${name} -F -`, { input: msg + '\n', stdio: ['pipe', 'inherit', 'inherit'] });
}

function hasStagedChanges() {
  try {
    execSync('git diff --cached --quiet', { stdio: 'pipe' });
    return false; // exit 0 => no staged diff
  } catch {
    return true; // exit 1 => there are staged changes
  }
}

function run(cmd) {
  console.log(`\n$ ${cmd}`);
  try {
    execSync(cmd, { stdio: 'inherit' });
    return true;
  } catch (e) {
    console.error(`\n✗ Failed: ${cmd}`);
    if (e.stderr) process.stderr.write(String(e.stderr));
    return false;
  }
}

function readPkg() {
  return JSON.parse(readFileSync('package.json', 'utf8'));
}

function setVersion(next) {
  const p = 'package.json';
  const txt = readFileSync(p, 'utf8');
  const out = txt.replace(/"version"\s*:\s*"[^"]+"/, `"version": "${next}"`);
  writeFileSync(p, out);
}

function bumpVersion(version, type) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/.exec(version);
  if (!m) throw new Error('Cannot parse version: ' + version);
  const M = +m[1];
  const m2 = +m[2];
  const p = +m[3];
  const pre = m[4];
  switch (type) {
    case 'patch':
      return `${M}.${m2}.${p + 1}`;
    case 'minor':
      return `${M}.${m2 + 1}.0`;
    case 'major':
      return `${M + 1}.0.0`;
    case 'prerelease': {
      const tag = 'pre';
      if (pre && pre.startsWith(tag)) {
        const n = parseInt(pre.slice(tag.length + 1), 10) || 0;
        return `${M}.${m2}.${p}-${tag}.${n + 1}`;
      }
      return `${M}.${m2}.${p + 1}-${tag}.0`;
    }
    default:
      throw new Error('Unknown bump type: ' + type);
  }
}

const OPTIONS = [
  { type: 'patch', label: 'patch' },
  { type: 'minor', label: 'minor' },
  { type: 'major', label: 'major' },
  { type: 'prerelease', label: 'prerelease' },
];
const LINES = OPTIONS.length + 2; // header + current + options

function renderMenu(current, index) {
  process.stdout.write(`\x1b[${LINES}A\x1b[J`);
  process.stdout.write('Select release version  (↑/↓ move · Enter confirm · Ctrl+C cancel)\n');
  process.stdout.write(`  current: ${current}\n`);
  OPTIONS.forEach((o, i) => {
    const sel = i === index ? '>' : ' ';
    const next = bumpVersion(current, o.type);
    const mark = i === index ? '\x1b[1m' : '';
    const reset = i === index ? '\x1b[0m' : '';
    process.stdout.write(` ${sel} ${mark}${o.label.padEnd(11)}${reset} →  ${next}\n`);
  });
}

function selectVersion(current) {
  if (bumpArg) {
    const o = OPTIONS.find((x) => x.type === bumpArg);
    if (!o) throw new Error('Invalid --bump: ' + bumpArg);
    return Promise.resolve(o.type);
  }
  if (YES) return Promise.resolve('patch');

  let index = 0; // default selection = patch
  process.stdout.write('\n');
  renderMenu(current, index);

  return new Promise((resolve, reject) => {
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();

    const cleanup = () => {
      process.stdin.setRawMode(false);
      process.stdin.removeListener('keypress', onKey);
      process.stdin.pause();
      process.stdout.write('\n');
    };
    const onKey = (str, key) => {
      if (!key) return;
      if (key.ctrl && key.name === 'c') {
        cleanup();
        reject(new Error('Cancelled by user'));
        return;
      }
      if (key.name === 'up') {
        index = (index + OPTIONS.length - 1) % OPTIONS.length;
        renderMenu(current, index);
      } else if (key.name === 'down') {
        index = (index + 1) % OPTIONS.length;
        renderMenu(current, index);
      } else if (key.name === 'return') {
        cleanup();
        resolve(OPTIONS[index].type);
      }
    };
    process.stdin.on('keypress', onKey);
  });
}

async function promptCommitMessage() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((res) => {
    rl.question('  Enter commit message: ', (a) => {
      rl.close();
      res(a.trim() || 'chore: pre-release updates');
    });
  });
}

async function main() {
  console.log('=== loadforge release ===');

  // 1. code review
  console.log('\n[1/6] Code review (abort on failure)...');
  if (!run('node scripts/review.js')) {
    console.error('\n✗ Code review failed. Aborting release.');
    process.exit(1);
  }
  if (DRY) console.log('  (dry-run) review passed — would proceed.');

  // 2. uncommitted working-tree check
  console.log('\n[2/6] Checking working tree...');
  const status = git('status --porcelain', true);
  if (status) {
    console.log('  Uncommitted changes detected:');
    console.log(status.split('\n').map((l) => '    ' + l).join('\n'));
    let msg;
    if (DRY || YES || bumpArg) {
      msg = 'chore: pre-release updates';
    } else {
      msg = await promptCommitMessage();
    }
    if (DRY) {
      console.log(`  (dry-run) would commit with message: ${msg}`);
    } else {
      git('add -A');
      gitCommit(msg);
      console.log('  Committed working-tree changes.');
    }
  } else {
    console.log('  Working tree clean — proceeding.');
  }

  // 3. version selection
  console.log('\n[3/6] Selecting version...');
  const current = readPkg().version;
  const type = await selectVersion(current);
  const next = bumpVersion(current, type);
  console.log(`  Release version: ${current} → ${next}  (${type})`);
  if (DRY) {
    console.log('  (dry-run) would bump package.json and continue.');
  } else {
    setVersion(next);
  }

  // 4. changelog
  console.log('\n[4/6] Generating changelog...');
  run('node scripts/changelog.js --release-notes');
  if (DRY) {
    console.log('  (dry-run) would commit CHANGELOG.md + package.json.');
  } else {
    git('add CHANGELOG.md package.json');
    if (hasStagedChanges()) {
      gitCommit(`chore: release v${next}`);
      console.log('  Committed changelog + version bump.');
    } else {
      console.log('  No CHANGELOG/package.json changes to commit — skipping.');
    }
  }

  // 5. tag
  console.log(`\n[5/6] Tagging v${next}...`);
  if (DRY) {
    console.log(`  (dry-run) would create tag v${next}.`);
  } else {
    gitTag(`v${next}`, `Release v${next}`);
    console.log(`  Created tag v${next}.`);
  }

  // 6. push to ALL configured remotes (the dual-remote gitee/github mirror
  //    setup), so origin and github never drift apart. Building, the GitHub
  //    release, and npm publish all run in CI (release.yml) triggered by the
  //    tag push.
  console.log('\n[6/6] Pushing to remotes (tags)...');
  if (DRY) {
    console.log('  (dry-run) would run:');
    console.log('    git push <each remote> main --tags');
    console.log('    (build + GitHub release + npm publish happen in CI)');
    console.log('\n=== dry-run complete ===');
    process.exit(0);
  }

  const remotes = git('remote', true)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (remotes.length === 0) {
    console.error('\n⚠️ No git remotes configured — cannot push.');
    process.exit(1);
  }

  let okCount = 0;
  for (const r of remotes) {
    if (run(`git push ${r} main --tags`)) okCount++;
  }

  if (okCount === 0) {
    console.error('\n⚠️ All pushes failed — cannot trigger the CI release.');
    process.exit(1);
  }

  console.log(
    `\n=== pushed v${next} to ${okCount}/${remotes.length} remote(s) — CI will build, draft the GitHub release, and publish to npm ===`
  );
}

main().catch((e) => {
  console.error('\nRelease aborted:', e.message || e);
  process.exit(1);
});
