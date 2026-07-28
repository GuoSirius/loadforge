// Load/stress test presets. Values can be overridden by CLI flags.
// rate = 0 means "as fast as possible" (unlimited).

export const PROFILES = {
  light: {
    concurrency: 10,
    rate: 50,
    durationSec: 30,
    rampUpSec: 3,
    workers: 1,
    method: 'GET',
    timeoutMs: 10000,
  },
  normal: {
    concurrency: 50,
    rate: 500,
    durationSec: 60,
    rampUpSec: 5,
    workers: 0, // 0 = auto (os.cpus().length)
    method: 'GET',
    timeoutMs: 10000,
  },
  stress: {
    concurrency: 200,
    rate: 5000,
    durationSec: 120,
    rampUpSec: 10,
    workers: 0,
    method: 'GET',
    timeoutMs: 8000,
  },
  extreme: {
    concurrency: 1000,
    rate: 0, // unlimited, full load
    durationSec: 180,
    rampUpSec: 15,
    workers: 0,
    method: 'GET',
    timeoutMs: 8000,
  },
};

export const DEFAULT_PROFILE = 'normal';
