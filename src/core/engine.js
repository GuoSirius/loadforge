// Orchestrator: spawns N forked child processes (one per worker) so the load
// is distributed across all CPU cores for true full-load testing.

import { fork } from 'node:child_process';
import { resolve } from 'node:path';
import { Reporter } from './reporter.js';

// When running as a Single Executable Application (SEA), Node launches the
// binary with NO script argument (argv[1] is undefined), so we fork the binary
// itself. A normally executed bundle has argv[1] set to its own path. This
// avoids relying on `import.meta.url` / `process.sea`, which are unreliable
// inside a CJS-bundled SEA binary.
function entryPath() {
  return process.argv[1] ? resolve(process.argv[1]) : process.execPath;
}

export async function runEngine(config) {
  const workers = config.workers;
  const perWorkerRate = config.rate > 0 ? Math.ceil(config.rate / workers) : 0;
  const reporter = new Reporter();
  reporter.startLive();

  await new Promise((resolve) => {
    let finished = 0;
    for (let i = 0; i < workers; i++) {
      const cp = fork(entryPath(), [], {
        env: { ...process.env, LOADFORGE_WORKER: '1' },
        stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
      });
      cp.on('message', (m) => {
        if (m && (m.type === 'stats' || m.type === 'done')) {
          reporter.merge(m.id, m);
        } else if (m && m.type === 'error') {
          console.error(`[worker ${m.id}] ${m.message}`);
        }
      });
      cp.on('exit', (code) => {
        if (code && code !== 0) console.error(`worker ${i} exited with code ${code}`);
        if (++finished === workers) resolve();
      });
      cp.send({ type: 'start', config: { ...config, id: i, rate: perWorkerRate } });
    }
  });

  reporter.stopLive();
  const summary = reporter.finalize(config);
  if (config.report) await reporter.writeReport(config.report, config);
  return summary;
}
