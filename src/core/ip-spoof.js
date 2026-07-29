// Application-layer client-IP spoofing for self-tests.
//
// IMPORTANT — scope & limits of this feature:
//   This ONLY sets the X-Forwarded-For / X-Real-IP / X-Client-IP request
//   headers that the TARGET APPLICATION reads to determine "the client IP".
//   It does NOT change the TCP source IP — the server's connection logs,
//   firewall, and OS still record the machine's real source IP. Use a proxy
//   (HTTP/SOCKS) if you need genuine network-layer hiding.
//
// We deliberately avoid handing out reserved / private / special-use ranges
// (RFC 1918, loopback, link-local, CGNAT, benchmarking, multicast, etc.) so a
// fake IP looks like a real public client and won't be silently dropped or
// misinterpreted by the target's IP-parsing logic.

const randByte = () => Math.floor(Math.random() * 256);

// Returns true if the first two octets (a.b) land in a range we don't want to
// hand out as a fake "public" client IP.
function isReservedV4(a, b) {
  if (a === 0 || a === 10 || a === 127 || a === 169 || a >= 224) return true; // 0/8, 10/8, loopback, link-local, multicast+reserved
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64/10 CGNAT
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12 private
  if (a === 192 && (b === 0 || b === 168)) return true; // 192.0/24, 192.168/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18/15 benchmarking
  return false;
}

export function randomPublicIpV4() {
  let a, b;
  do {
    a = randByte();
    b = randByte();
  } while (isReservedV4(a, b));
  return `${a}.${b}.${randByte()}.${randByte()}`;
}

const HEX = '0123456789abcdef';
const hexBlock = (n) =>
  Array.from({ length: n }, () => HEX[Math.floor(Math.random() * 16)]).join('');

// Global unicast 2000::/3 — starts with a '2', looks like a real public IPv6.
export function randomPublicIpV6() {
  return `2${hexBlock(3)}:${hexBlock(4)}:${hexBlock(4)}:${hexBlock(4)}:${hexBlock(4)}:${hexBlock(4)}:${hexBlock(4)}:${hexBlock(4)}`;
}

export function randomClientIp({ v6 = false } = {}) {
  return v6 ? randomPublicIpV6() : randomPublicIpV4();
}

// Detect a user-supplied literal IP (IPv4 or IPv6) vs. a mode keyword.
export function isIpLiteral(s) {
  if (
    /^\d{1,3}(\.\d{1,3}){3}$/.test(s) &&
    s.split('.').every((o) => Number(o) >= 0 && Number(o) <= 255)
  ) {
    return true;
  }
  if (s.includes(':') && /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/.test(s)) {
    return true;
  }
  return false;
}
