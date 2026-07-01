'use strict';

const crypto = require('crypto');

function generateUserId() {
  return crypto.randomUUID().slice(0, 8);
}

function generateRoomId() {
  return 'room_' + Date.now().toString(36) + '_' + crypto.randomBytes(4).toString('hex');
}

module.exports = { generateUserId, generateRoomId };
