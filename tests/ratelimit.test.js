'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const RateLimiter = require('../src/ratelimit');

describe('RateLimiter', () => {
  let rl;

  beforeEach(() => {
    rl = new RateLimiter();
  });

  it('allows under limit', () => {
    const socket = { id: 1 };
    for (let i = 0; i < 19; i++) {
      assert.strictEqual(rl.isLimited(socket), false);
    }
  });

  it('limits over threshold', () => {
    const socket = { id: 1 };
    const config = require('../src/config');
    for (let i = 0; i < config.RATE_LIMIT_MAX + 1; i++) {
      rl.isLimited(socket);
    }
    assert.strictEqual(rl.isLimited(socket), true);
  });

  it('removes socket', () => {
    const socket = { id: 1 };
    rl.isLimited(socket);
    rl.remove(socket);
    // After removal, should start fresh
    assert.strictEqual(rl.isLimited(socket), false);
  });
});
