'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');

describe('Config', () => {
  it('loads default values', () => {
    const config = require('../src/config');
    assert.strictEqual(typeof config.PORT, 'number');
    assert.ok(config.PORT > 0);
    assert.strictEqual(typeof config.MAX_WAITING, 'number');
    assert.strictEqual(typeof config.RATE_LIMIT_MAX, 'number');
    assert.strictEqual(typeof config.HEARTBEAT_INTERVAL, 'number');
  });

  it('has all required fields', () => {
    const config = require('../src/config');
    const required = ['PORT', 'MAX_WAITING', 'HEARTBEAT_INTERVAL', 'HEARTBEAT_TIMEOUT',
      'RATE_LIMIT_MAX', 'RATE_LIMIT_WINDOW', 'MAX_MESSAGE_SIZE', 'ROOM_TTL', 'MAX_ROOMS'];
    for (const key of required) {
      assert.ok(key in config, `Missing config key: ${key}`);
    }
  });
});
