'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { generateUserId, generateRoomId } = require('../src/crypto');

describe('Crypto', () => {
  it('generates unique user IDs', () => {
    const ids = new Set();
    for (let i = 0; i < 100; i++) {
      ids.add(generateUserId());
    }
    assert.strictEqual(ids.size, 100, 'All user IDs should be unique');
  });

  it('generates unique room IDs', () => {
    const ids = new Set();
    for (let i = 0; i < 100; i++) {
      ids.add(generateRoomId());
    }
    assert.strictEqual(ids.size, 100, 'All room IDs should be unique');
  });

  it('room IDs start with room_', () => {
    const id = generateRoomId();
    assert.ok(id.startsWith('room_'), `Room ID should start with room_: ${id}`);
  });

  it('user IDs are 8 characters', () => {
    const id = generateUserId();
    assert.strictEqual(id.length, 8, `User ID should be 8 chars: ${id}`);
  });
});
