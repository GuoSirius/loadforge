// loadforge — public library API.
//
// Safe building blocks for programmatic use. The CLI entry lives in cli.js
// (and the SEA binary); this module intentionally pulls in NO CLI side effects
// so it can be imported from any ESM or CJS project.
//
//   // ESM
//   import { buildHeaders, PROFILES, requiresOwnTargetConfirmation } from 'loadforge';
//   // CJS
//   const { buildHeaders, PROFILES } = require('loadforge');

export { PROFILES, DEFAULT_PROFILE } from './config/profiles.js';
export { requiresOwnTargetConfirmation } from './core/guard.js';
export { buildHeaders, FINGERPRINT_COUNT } from './core/browser-sim.js';
export {
  randomClientIp,
  randomPublicIpV4,
  randomPublicIpV6,
  isIpLiteral,
} from './core/ip-spoof.js';
export { Histogram, Reporter } from './core/reporter.js';
