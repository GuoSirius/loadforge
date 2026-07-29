// loadforge — pre-launch load & stress self-test toolkit.
//
// ETHICAL USE: This tool is intended ONLY to test infrastructure you own or
// are authorized to test. Do not point it at third-party sites. Running against
// a public host requires the explicit --i-own-this-target flag.

import os from 'node:os';
import { parseArgs } from 'node:util';
import { PROFILES, DEFAULT_PROFILE } from './config/profiles.js';
import { requiresOwnTargetConfirmation } from './core/guard.js';
import { isIpLiteral } from './core/ip-spoof.js';

const HELP = `
loadforge — pre-launch load & stress self-test toolkit (own sites only)

Usage:
  loadforge -t <url> [options]

Required:
  -t, --target <url>        Target URL to self-test

Workers / load:
  -w, --workers <n>         Number of parallel processes (default: CPU count)
      --max                 Use all CPU cores (alias for -w = os.cpus().length)
  -c, --concurrency <n>     Concurrent in-flight requests per worker
  -r, --rate <n>            Target requests/sec total (0 = unlimited / full load)
  -d, --duration <s|m|h>    Test duration, e.g. 30s, 5m, 1h
      --ramp-up <s>         Gradually scale up load over N seconds
      --profile <name>      Preset: light | normal | stress | extreme

Request:
  -m, --method <verb>       HTTP method (default GET)
      --payload <string>    Request body (for POST/PUT)
      --headers <h:v>       Extra header, repeatable, e.g. --headers "X-Key: 1"
      --json                Use JSON Accept header (API targets)
      --browser             Use real headless Chromium (Playwright) per request
      --spoof-ip <mode>     Application-layer client IP advertised to the target
                            app via X-Forwarded-For / X-Real-IP / X-Client-IP.
                            pool (default) | random | off | <ip literal>.
                            Per-request randomized IP — great for testing your own
                            rate-limit / geo / multi-tenant logic.
                            NOTE: only affects headers the app reads, NOT the real
                            TCP source IP. See README for the full caveat.
      --spoof-ipv6          Generate IPv6 client addresses in random/pool mode.
      --spoof-ip-pool <n>   Pool size for 'pool' mode (default 1024).

Output:
      --report <format>     Write report file: json | csv
      --i-own-this-target   REQUIRED when target is a public host
      --dry-run             Print resolved config and exit (no traffic)
  -h, --help                Show this help

Examples:
  loadforge -t http://localhost:8080 -d 30s --profile normal
  loadforge -t https://staging.mysite.com -d 2m -c 200 -r 5000 --i-own-this-target
  loadforge -t http://localhost:3000 --max --profile extreme
`;

function parseDuration(s) {
  if (s == null) return null;
  const m = /^(\d+)\s*(s|m|h)?$/.exec(String(s).trim());
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const u = m[2] || 's';
  return u === 'h' ? n * 3600 : u === 'm' ? n * 60 : n;
}

function parseHeaders(list) {
  const out = {};
  for (const item of list || []) {
    const idx = item.indexOf(':');
    if (idx === -1) continue;
    const k = item.slice(0, idx).trim();
    const v = item.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

async function workerBootstrap() {
  const { runWorker } = await import('./core/worker.js');
  process.on('message', async (m) => {
    if (m && m.type === 'start') {
      try {
        await runWorker(m.config, (msg) => {
          if (process.send) process.send(msg);
        });
      } catch (e) {
        if (process.send) process.send({ type: 'error', id: m.config.id, message: String(e) });
      }
      process.exit(0);
    }
  });
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: false,
    options: {
      target: { type: 'string', short: 't' },
      concurrency: { type: 'string', short: 'c' },
      workers: { type: 'string', short: 'w' },
      rate: { type: 'string', short: 'r' },
      duration: { type: 'string', short: 'd' },
      method: { type: 'string', short: 'm', default: 'GET' },
      payload: { type: 'string' },
      profile: { type: 'string' },
      'ramp-up': { type: 'string' },
      browser: { type: 'boolean', default: false },
      report: { type: 'string' },
      'i-own-this-target': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      headers: { type: 'string', multiple: true },
      'spoof-ip': { type: 'string' },
      'spoof-ipv6': { type: 'boolean', default: false },
      'spoof-ip-pool': { type: 'string' },
      max: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(HELP);
    return;
  }

  if (!values.target) {
    console.error('Error: --target <url> is required. Use --help for usage.\n');
    process.exit(1);
  }

  // validate target URL
  try {
    new URL(values.target);
  } catch {
    console.error(`Error: invalid target URL: ${values.target}\n`);
    process.exit(1);
  }

  // ethical guardrail
  if (requiresOwnTargetConfirmation(values.target) && !values['i-own-this-target']) {
    console.error('⚠️  Target is a public host. Refusing to run.\n');
    console.error('    loadforge is for testing YOUR OWN infrastructure only.');
    console.error('    If you own/authorize this target, re-run with: --i-own-this-target\n');
    process.exit(1);
  }

  const profileName = values.profile || DEFAULT_PROFILE;
  if (!PROFILES[profileName]) {
    console.error(`Error: unknown profile "${profileName}". Use light|normal|stress|extreme.\n`);
    process.exit(1);
  }
  const base = { ...PROFILES[profileName] };

  const durationSec = parseDuration(values.duration) ?? base.durationSec;
  const concurrency = values.concurrency ? parseInt(values.concurrency, 10) : base.concurrency;
  const rate = values.rate != null ? parseInt(values.rate, 10) : base.rate;
  const rampUpSec = values['ramp-up'] ? parseInt(values['ramp-up'], 10) : base.rampUpSec;
  const method = (values.method || base.method || 'GET').toUpperCase();
  const payload = values.payload || null;
  const headers = parseHeaders(values.headers);

  // resolve + validate application-layer client-IP spoofing
  // default to 'pool' so a plain run already hides the real client IP
  let spoofIp = values['spoof-ip'] || 'pool';
  if (spoofIp === 'off' && values['spoof-ipv6']) spoofIp = 'random'; // v6 implies random
  const SPOOF_MODES = ['off', 'random', 'pool'];
  if (!SPOOF_MODES.includes(spoofIp) && !isIpLiteral(spoofIp)) {
    console.error(
      `Error: --spoof-ip must be off | random | pool | <ip literal>, got "${spoofIp}".\n`
    );
    process.exit(1);
  }
  const spoofIpv6 = !!values['spoof-ipv6'];
  const spoofIpPool = values['spoof-ip-pool'] ? parseInt(values['spoof-ip-pool'], 10) : 1024;
  if (spoofIp === 'pool' && (!Number.isFinite(spoofIpPool) || spoofIpPool < 2)) {
    console.error('Error: --spoof-ip-pool must be an integer >= 2.\n');
    process.exit(1);
  }

  let workers = base.workers;
  if (values.max) workers = os.cpus().length;
  else if (values.workers) workers = parseInt(values.workers, 10);
  if (!workers || workers < 1) workers = os.cpus().length;

  const config = {
    target: values.target,
    workers,
    concurrency,
    rate: rate < 0 ? 0 : rate,
    durationSec,
    rampUpSec,
    method,
    payload,
    headers,
    spoofIp,
    spoofIpv6,
    spoofIpPool,
    browser: values.browser,
    json: values.json,
    timeoutMs: base.timeoutMs,
    report: values.report || null,
  };

  console.log('loadforge — pre-launch self-test (own infrastructure only)');
  console.log(
    `target=${config.target} workers=${config.workers} concurrency=${config.concurrency} ` +
      `rate=${config.rate || 'unlimited'} duration=${config.durationSec}s ` +
      `mode=${config.browser ? 'browser(playwright)' : 'fingerprint'}` +
      (config.spoofIp && config.spoofIp !== 'off'
        ? ` clientIp=${config.spoofIp}${config.spoofIpv6 ? '(v6)' : ''}`
        : '')
  );

  if (values['dry-run']) {
    console.log('\n[dry-run] resolved config:');
    console.log(JSON.stringify(config, null, 2));
    return;
  }

  const { runEngine } = await import('./core/engine.js');
  await runEngine(config);
}

if (process.env.LOADFORGE_WORKER === '1') {
  workerBootstrap();
} else {
  main().catch((e) => {
    console.error('Fatal:', e);
    process.exit(1);
  });
}
