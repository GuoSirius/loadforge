import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requiresOwnTargetConfirmation } from '../src/core/guard.js';
import { PROFILES } from '../src/config/profiles.js';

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
