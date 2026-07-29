// Realistic browser fingerprint pools.
// Each entry mimics a real desktop browser's request signature so that the
// traffic your server sees during a self-test closely resembles genuine user
// traffic (useful to validate your own anti-bot / rate-limit defenses).

const POOL = [
  {
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    secChUa: '"Not/A)Brand";v="8", "Chromium";v="126", "Google Chrome";v="126"',
    platform: '"Windows"',
  },
  {
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    secChUa: '"Not/A)Brand";v="8", "Chromium";v="126", "Google Chrome";v="126"',
    platform: '"macOS"',
  },
  {
    ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    secChUa: '"Not/A)Brand";v="8", "Chromium";v="125", "Google Chrome";v="125"',
    platform: '"Linux"',
  },
  {
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
    secChUa: null,
    platform: '"Windows"',
  },
  {
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    secChUa: null,
    platform: '"macOS"',
  },
  {
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    secChUa: null,
    platform: '"iOS"',
  },
];

const ACCEPT_HTML =
  'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7';
const ACCEPT_ANY =
  'application/json, text/plain, */*';
const LANG_POOL = [
  'en-US,en;q=0.9',
  'zh-CN,zh;q=0.9,en;q=0.8',
  'en-GB,en;q=0.9',
  'de-DE,de;q=0.9,en;q=0.8',
  'ja-JP,ja;q=0.9,en;q=0.8',
];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Build a realistic request header set.
 * @param {object} [overrides] explicit headers to merge on top (CLI --headers)
 * @param {boolean} [json] use JSON Accept (for API targets)
 * @param {string|null} [clientIp] application-layer client IP to advertise via
 *   X-Forwarded-For / X-Real-IP / X-Client-IP (null = do not set). See
 *   src/core/ip-spoof.js for scope & limits — this never changes the TCP source
 *   IP, only the headers your target app reads.
 */
export function buildHeaders(overrides = {}, json = false, clientIp = null) {
  const fp = pick(POOL);
  const h = {
    'accept': json ? ACCEPT_ANY : ACCEPT_HTML,
    'accept-language': pick(LANG_POOL),
    'accept-encoding': 'gzip, deflate, br, zstd',
    'upgrade-insecure-requests': '1',
    'user-agent': fp.ua,
    'sec-fetch-site': 'none',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-user': '?1',
    'sec-fetch-dest': 'document',
    'cache-control': 'max-age=0',
  };
  if (fp.secChUa) {
    h['sec-ch-ua'] = fp.secChUa;
    h['sec-ch-ua-mobile'] = fp.platform === '"iOS"' ? '?1' : '?0';
    h['sec-ch-ua-platform'] = fp.platform;
  }
  // advertise a (possibly spoofed) client IP at the app layer, then let
  // explicit --headers overrides win so a user can force their own value
  if (clientIp) {
    h['x-forwarded-for'] = clientIp;
    h['x-real-ip'] = clientIp;
    h['x-client-ip'] = clientIp;
  }
  // merge explicit overrides last so user values win
  for (const [k, v] of Object.entries(overrides)) {
    h[k.toLowerCase()] = v;
  }
  return h;
}

export const FINGERPRINT_COUNT = POOL.length;
