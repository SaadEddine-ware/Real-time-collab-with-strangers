'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const RoomManager = require('../src/room');

describe('RoomManager', () => {
  let rm;

  beforeEach(() => {
    rm = new RoomManager();
  });

  it('adds to waiting queue', () => {
    const result = rm.addWaiting({ id: 1 }, 'user1');
    assert.strictEqual(result, true);
    assert.strictEqual(rm.waiting.length, 1);
  });

  it('rejects when queue is full', () => {
    const config = require('../src/config');
    for (let i = 0; i < config.MAX_WAITING; i++) {
      rm.addWaiting({ id: i }, `user${i}`);
    }
    const result = rm.addWaiting({ id: 999 }, 'overflow');
    assert.strictEqual(result, null);
  });

  it('pairs two users', () => {
    const socket1 = { id: 1 };
    const socket2 = { id: 2 };
    rm.addWaiting(socket1, 'user1');
    const result = rm.pair(socket2, 'user2');
    assert.ok(result);
    assert.ok(result.roomId);
    assert.strictEqual(result.partnerSocket, socket1);
    assert.strictEqual(result.partnerId, 'user1');
  });

  it('returns null when no one is waiting', () => {
    const result = rm.pair({ id: 1 }, 'user1');
    assert.strictEqual(result, null);
  });

  it('removes from waiting queue', () => {
    const socket = { id: 1 };
    rm.addWaiting(socket, 'user1');
    assert.strictEqual(rm.waiting.length, 1);
    rm.removeWaiting(socket);
    assert.strictEqual(rm.waiting.length, 0);
  });

  it('manages room lifecycle', () => {
    const socket1 = { id: 1 };
    const socket2 = { id: 2 };
    rm.addWaiting(socket1, 'user1');
    const result = rm.pair(socket2, 'user2');
    const room = rm.getRoom(result.roomId);
    assert.ok(room);
    assert.strictEqual(room.code, '');
    assert.strictEqual(room.language, 'Python');
    rm.deleteRoom(result.roomId);
    assert.strictEqual(rm.getRoom(result.roomId), undefined);
  });

  it('reports stats', () => {
    const stats = rm.getStats();
    assert.strictEqual(stats.rooms, 0);
    assert.strictEqual(stats.waiting, 0);
  });
});
