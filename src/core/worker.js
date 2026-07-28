// Per-process load generator. Runs inside a forked child (or SEA worker).
// Two modes:
//   - lightweight (default): native fetch with realistic browser headers
//   - browser (--browser): real headless Chromium via Playwright

import { buildHeaders } from './browser-sim.js';
import { Histogram } from './reporter.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function doRequest(config, hist) {
  const t0 = performance.now();
  try {
    const headers = buildHeaders(config.headers || {}, config.json === true);
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), config.timeoutMs);
    const isBody = config.method !== 'GET' && config.method !== 'HEAD' && config.payload;
    const res = await fetch(config.target, {
      method: config.method,
      headers,
      body: isBody ? config.payload : undefined,
      signal: ctrl.signal,
      redirect: 'follow',
    });
    clearTimeout(to);
    hist.add(performance.now() - t0);
    if (res.status >= 200 && res.status < 400) return 'ok';
    if (res.status >= 400 && res.status < 500) return 'clientErr';
    return 'serverErr';
  } catch {
    hist.add(performance.now() - t0);
    return 'timeout';
  }
}

async function runBrowserMode(config, c, hist, send, start, end, rampMs, gap) {
  let pw;
  try {
    pw = await import('playwright');
  } catch {
    send({
      type: 'error',
      id: config.id,
      message:
        'Playwright not installed. Run: npm i playwright && npx playwright install chromium',
    });
    return;
  }
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext();
  const pageCount = Math.min(config.concurrency, 50); // cap tabs to avoid OOM
  const pages = [];
  for (let i = 0; i < pageCount; i++) {
    const p = await ctx.newPage();
    p.__busy = false;
    pages.push(p);
  }
  let lastLaunch = 0;
  while (Date.now() < end) {
    const now = Date.now();
    if (gap > 0 && now - lastLaunch < gap) {
      await sleep(2);
      continue;
    }
    const page = pages.find((p) => !p.__busy);
    if (!page) {
      await sleep(5);
      continue;
    }
    lastLaunch = Date.now();
    c.sent++;
    page.__busy = true;
    const t0 = performance.now();
    page
      .goto(config.target, { waitUntil: 'domcontentloaded', timeout: config.timeoutMs })
      .then(() => {
        hist.add(performance.now() - t0);
        c.ok++;
      })
      .catch(() => {
        hist.add(performance.now() - t0);
        c.timeout++;
      })
      .finally(() => {
        page.__busy = false;
      });
  }
  while (pages.some((p) => p.__busy)) await sleep(10);
  await browser.close();
}

export async function runWorker(config, send) {
  const hist = new Histogram();
  const c = { sent: 0, ok: 0, clientErr: 0, serverErr: 0, timeout: 0, inflight: 0 };
  const start = Date.now();
  const durationMs = config.durationSec * 1000;
  const rampMs = (config.rampUpSec || 0) * 1000;
  const end = start + durationMs;
  const rate = config.rate > 0 ? config.rate : 0; // per-worker rate
  const gap = rate > 0 ? 1000 / rate : 0;
  let lastLaunch = 0;

  const reportTimer = setInterval(() => {
    send({
      type: 'stats',
      id: config.id,
      sent: c.sent,
      ok: c.ok,
      clientErr: c.clientErr,
      serverErr: c.serverErr,
      timeout: c.timeout,
      hist: hist.snapshot(),
    });
  }, 250);
  if (reportTimer.unref) reportTimer.unref();

  const doOne = () =>
    doRequest(config, hist).then((r) => {
      c.inflight--;
      c[r]++;
    });

  if (config.browser) {
    await runBrowserMode(config, c, hist, send, start, end, rampMs, gap);
  } else {
    while (Date.now() < end) {
      const elapsed = Date.now() - start;
      const rampFactor = rampMs > 0 ? Math.min(1, elapsed / rampMs) : 1;
      const curConc = Math.max(1, Math.floor(config.concurrency * rampFactor));
      const now = Date.now();
      if (c.inflight < curConc) {
        if (gap > 0 && now - lastLaunch < gap) {
          await sleep(Math.min(2, gap - (now - lastLaunch)));
          continue;
        }
        lastLaunch = Date.now();
        c.inflight++;
        c.sent++;
        doOne();
      } else {
        await sleep(2);
      }
    }
  }

  while (c.inflight > 0) await sleep(5);
  clearInterval(reportTimer);
  const final = {
    type: 'stats',
    id: config.id,
    sent: c.sent,
    ok: c.ok,
    clientErr: c.clientErr,
    serverErr: c.serverErr,
    timeout: c.timeout,
    hist: hist.snapshot(),
  };
  send(final);
  return final;
}
