import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requiresOwnTargetConfirmation } from '../src/core/guard.js';
import { PROFILES } from '../src/config/profiles.js';
import {
  randomPublicIpV4,
  randomPublicIpV6,
  randomClientIp,
  isIpLiteral,
} from '../src/core/ip-spoof.js';
import { buildHeaders } from '../src/core/browser-sim.js';

test('localhost does NOT require confirmation', () => {
  assert.equal(requiresOwnTargetConfirmation('http://localhost:8080'), false);
  assert.equal(requiresOwnTargetConfirmation('http://127.0.0.1/'), false);
  assert.equal(requiresOwnTargetConfirmation('http://[::1]/'), false);
});

test('private IPs do NOT require confirmation', () => {
  assert.equal(requiresOwnTargetConfirmation('http://192.168.1.10/'), false);
  assert.equal(requiresOwnTargetConfirmation('http://10.0.0.5/'), false);
  assert.equal(requiresOwnTargetConfirmation('http://172.16.5.5/'), false);
});

test('public IPs REQUIRE confirmation', () => {
  assert.equal(requiresOwnTargetConfirmation('http://172.32.5.5/'), true);
});

test('public hosts REQUIRE confirmation', () => {
  assert.equal(requiresOwnTargetConfirmation('https://example.com/'), true);
  assert.equal(requiresOwnTargetConfirmation('https://1.2.3.4/'), true);
});

test('profiles have sane defaults', () => {
  for (const [name, p] of Object.entries(PROFILES)) {
    assert.ok(p.concurrency > 0, `${name} concurrency`);
    assert.ok(p.durationSec > 0, `${name} duration`);
    assert.ok(p.timeoutMs > 0, `${name} timeout`);
  }
  assert.equal(PROFILES.extreme.rate, 0, 'extreme is unlimited');
});

const RESERVED = [
  /^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2[0-9]|3[01])\./,
  /^192\.168\./, /^192\.0\./, /^100\.(6[4-9]|7[0-9]|8[0-9]|9[0-9]|10[0-9]|11[0-9]|12[0-7])\./,
  /^198\.1[89]\./, /^22[4-9]\./, /^2[3-9][0-9]\./,
];
const isV4 = (s) => /^(\d{1,3}\.){3}\d{1,3}$/.test(s);

test('randomPublicIpV4 never returns a reserved/private range', () => {
  for (let i = 0; i < 5000; i++) {
    const ip = randomPublicIpV4();
    assert.ok(isV4(ip), `valid IPv4: ${ip}`);
    for (const re of RESERVED) assert.ok(!re.test(ip), `unexpected reserved IP: ${ip}`);
  }
});

test('randomPublicIpV4 octets are within 0-255', () => {
  for (let i = 0; i < 1000; i++) {
    const ip = randomPublicIpV4();
    for (const o of ip.split('.')) assert.ok(Number(o) >= 0 && Number(o) <= 255, `octet ${o}`);
  }
});

test('randomPublicIpV6 looks like global unicast (starts with 2)', () => {
  for (let i = 0; i < 500; i++) {
    const ip = randomPublicIpV6();
    assert.ok(ip.startsWith('2'), `global unicast prefix: ${ip}`);
    assert.equal(ip.split(':').length, 8, `8 groups: ${ip}`);
  }
});

test('randomClientIp honors v6 flag', () => {
  for (let i = 0; i < 200; i++) {
    assert.ok(isV4(randomClientIp({ v6: false })));
    assert.ok(randomClientIp({ v6: true }).includes(':'), 'v6 has colons');
  }
});

test('isIpLiteral detects IPv4/IPv6 and rejects keywords', () => {
  assert.equal(isIpLiteral('203.0.113.7'), true);
  assert.equal(isIpLiteral('2001:db8::1'), true);
  assert.equal(isIpLiteral('random'), false);
  assert.equal(isIpLiteral('pool'), false);
  assert.equal(isIpLiteral('off'), false);
  assert.equal(isIpLiteral('256.1.1.1'), false, 'out-of-range octet');
  assert.equal(isIpLiteral('1.2.3'), false, 'too few octets');
});

test('buildHeaders injects client IP app-layer headers', () => {
  const h = buildHeaders({}, false, '203.0.113.45');
  assert.equal(h['x-forwarded-for'], '203.0.113.45');
  assert.equal(h['x-real-ip'], '203.0.113.45');
  assert.equal(h['x-client-ip'], '203.0.113.45');
});

test('buildHeaders omits client IP when null', () => {
  const h = buildHeaders({}, false, null);
  assert.equal(h['x-forwarded-for'], undefined);
});

test('buildHeaders lets explicit --headers override a spoofed IP', () => {
  const h = buildHeaders({ 'X-Forwarded-For': '1.2.3.4' }, false, '203.0.113.45');
  assert.equal(h['x-forwarded-for'], '1.2.3.4', 'user override wins');
});
