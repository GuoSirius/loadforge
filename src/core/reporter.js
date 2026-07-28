// Metrics: latency histogram + live/aggregated reporting.

const BUCKET_MS = 100;
const BUCKET_COUNT = 60; // 0-100ms ... 5900-6000ms, last bucket = catch-all

export class Histogram {
  constructor() {
    this.count = 0;
    this.sum = 0;
    this.min = Infinity;
    this.max = 0;
    this.buckets = new Array(BUCKET_COUNT).fill(0);
  }

  add(v) {
    this.count++;
    this.sum += v;
    if (v < this.min) this.min = v;
    if (v > this.max) this.max = v;
    let b = Math.floor(v / BUCKET_MS);
    if (b >= BUCKET_COUNT) b = BUCKET_COUNT - 1;
    this.buckets[b]++;
  }

  snapshot() {
    return {
      count: this.count,
      sum: this.sum,
      min: this.min === Infinity ? 0 : this.min,
      max: this.max,
      buckets: this.buckets.slice(),
    };
  }

  // p in [0,1] -> approximate latency percentile (ms)
  percentile(p) {
    if (this.count === 0) return 0;
    const target = p * this.count;
    let cum = 0;
    for (let i = 0; i < BUCKET_COUNT; i++) {
      cum += this.buckets[i];
      if (cum >= target) {
        return i * BUCKET_MS + BUCKET_MS / 2;
      }
    }
    return this.max;
  }

  avg() {
    return this.count ? this.sum / this.count : 0;
  }

  static merge(snaps) {
    const h = new Histogram();
    for (const s of snaps) {
      if (!s) continue;
      h.count += s.count;
      h.sum += s.sum;
      h.min = Math.min(h.min, s.min);
      h.max = Math.max(h.max, s.max);
      for (let i = 0; i < BUCKET_COUNT; i++) h.buckets[i] += s.buckets[i];
    }
    return h;
  }
}

const pad = (s, n) => String(s).padEnd(n);
const padStart = (s, n) => String(s).padStart(n);

export class Reporter {
  constructor() {
    this.workers = new Map();
    this.prevSent = 0;
    this.startTime = 0;
    this.timer = null;
    this.liveEnabled = true;
  }

  merge(id, snap) {
    this.workers.set(id, snap);
  }

  _globalSent() {
    let s = 0;
    for (const w of this.workers.values()) s += w.sent;
    return s;
  }

  _global() {
    let sent = 0, ok = 0, client = 0, server = 0, timeout = 0;
    const snaps = [];
    for (const w of this.workers.values()) {
      sent += w.sent; ok += w.ok; client += w.clientErr;
      server += w.serverErr; timeout += w.timeout;
      snaps.push(w.hist);
    }
    return { sent, ok, client, server, timeout, hist: Histogram.merge(snaps) };
  }

  startLive() {
    this.startTime = Date.now();
    this.prevSent = 0;
    if (!this.liveEnabled) return;
    this.timer = setInterval(() => this._tick(), 1000);
    if (this.timer.unref) this.timer.unref();
  }

  _tick() {
    const g = this._global();
    const now = Date.now();
    const elapsed = (now - this.startTime) / 1000;
    const sent = g.sent;
    const rps = elapsed > 0 ? Math.round((sent - this.prevSent)) : 0;
    this.prevSent = sent;
    const total = g.sent || 1;
    const okPct = ((g.ok / total) * 100).toFixed(1);
    const line =
      `[${(elapsed).toFixed(0)}s] ` +
      `RPS~${padStart(rps, 6)} ` +
      `sent=${padStart(sent, 8)} ` +
      `2xx/3xx=${okPct.padStart(5)}% ` +
      `4xx=${padStart(g.client, 5)} ` +
      `5xx=${padStart(g.server, 5)} ` +
      `timeout=${padStart(g.timeout, 5)} ` +
      `p95=${padStart(Math.round(g.hist.percentile(0.95)), 5)}ms`;
    process.stdout.write('\r' + line);
  }

  stopLive() {
    if (this.timer) clearInterval(this.timer);
    process.stdout.write('\n');
  }

  finalize(config) {
    const g = this._global();
    const total = g.sent || 1;
    const h = g.hist;
    const elapsed = (Date.now() - this.startTime) / 1000 || 1;
    const summary = {
      target: config.target,
      durationSec: Math.round(elapsed),
      workers: config.workers,
      concurrency: config.concurrency,
      rateLimit: config.rate,
      totalRequests: g.sent,
      avgRps: Math.round(g.sent / elapsed),
      ok2xx3xx: g.ok,
      clientErr4xx: g.client,
      serverErr5xx: g.server,
      timeout: g.timeout,
      okPct: +((g.ok / total) * 100).toFixed(2),
      latencyAvgMs: Math.round(h.avg()),
      latencyP50Ms: Math.round(h.percentile(0.5)),
      latencyP95Ms: Math.round(h.percentile(0.95)),
      latencyP99Ms: Math.round(h.percentile(0.99)),
      latencyMaxMs: Math.round(h.max),
    };
    this.lastSummary = summary;
    // human readable
    console.log('');
    console.log('==================  SUMMARY  ==================');
    console.log(`Target          : ${summary.target}`);
    console.log(`Duration        : ${summary.durationSec}s`);
    console.log(`Workers/Conc    : ${summary.workers} / ${summary.concurrency}`);
    console.log(`Total requests  : ${summary.totalRequests}`);
    console.log(`Avg RPS         : ${summary.avgRps}`);
    console.log(`Success 2xx/3xx : ${summary.ok2xx3xx} (${summary.okPct}%)`);
    console.log(`Client 4xx      : ${summary.clientErr4xx}`);
    console.log(`Server 5xx      : ${summary.serverErr5xx}`);
    console.log(`Timeout/error   : ${summary.timeout}`);
    console.log(`Latency avg/p50 : ${summary.latencyAvgMs}ms / ${summary.latencyP50Ms}ms`);
    console.log(`Latency p95/p99 : ${summary.latencyP95Ms}ms / ${summary.latencyP99Ms}ms`);
    console.log(`Latency max     : ${summary.latencyMaxMs}ms`);
    console.log('===============================================');
    return summary;
  }

  async writeReport(format, config) {
    const s = this.lastSummary;
    if (!s) return;
    if (format === 'json') {
      const file = `loadforge-report-${Date.now()}.json`;
      await import('node:fs/promises').then((fs) =>
        fs.writeFile(file, JSON.stringify(s, null, 2))
      );
      console.log(`Report written: ${file}`);
    } else if (format === 'csv') {
      const file = `loadforge-report-${Date.now()}.csv`;
      const csv = [
        'metric,value',
        `target,${s.target}`,
        `durationSec,${s.durationSec}`,
        `totalRequests,${s.totalRequests}`,
        `avgRps,${s.avgRps}`,
        `ok2xx3xx,${s.ok2xx3xx}`,
        `clientErr4xx,${s.clientErr4xx}`,
        `serverErr5xx,${s.serverErr5xx}`,
        `timeout,${s.timeout}`,
        `okPct,${s.okPct}`,
        `latencyAvgMs,${s.latencyAvgMs}`,
        `latencyP50Ms,${s.latencyP50Ms}`,
        `latencyP95Ms,${s.latencyP95Ms}`,
        `latencyP99Ms,${s.latencyP99Ms}`,
        `latencyMaxMs,${s.latencyMaxMs}`,
      ].join('\n');
      await import('node:fs/promises').then((fs) => fs.writeFile(file, csv));
      console.log(`Report written: ${file}`);
    }
  }
}
