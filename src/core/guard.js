// Safety guardrail: refuse to run against public hosts unless the operator
// explicitly confirms they own/authorize the target. This keeps the tool
// scoped to legitimate self-testing of your own infrastructure.

function isPrivateIPv4(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return false;
  if (p[0] === 10) return true;
  if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
  if (p[0] === 192 && p[1] === 168) return true;
  if (p[0] === 169 && p[1] === 254) return true; // link-local
  if (p[0] === 127) return true; // loopback
  if (p[0] === 0) return true;
  return false;
}

function isPrivateIPv6(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === '::1' || h === '::') return true;
  if (h.startsWith('fe80')) return true; // link-local
  if (h.startsWith('fc') || h.startsWith('fd')) return true; // unique local
  if (h === 'localhost') return true;
  return false;
}

/**
 * @param {string} targetUrl
 * @returns {boolean} true if the operator must pass --i-own-this-target
 */
export function requiresOwnTargetConfirmation(targetUrl) {
  let u;
  try {
    u = new URL(targetUrl);
  } catch {
    return true; // unparseable -> treat as needing confirmation
  }
  const host = u.hostname.toLowerCase();
  if (host === 'localhost') return false;
  if (host.includes(':')) return !isPrivateIPv6(host);
  return !isPrivateIPv4(host);
}
