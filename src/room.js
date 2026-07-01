'use strict';

const config = require('./config');
const logger = require('./logger');
const { generateRoomId } = require('./crypto');

class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.waiting = [];
  }

  addWaiting(socket, userId) {
    if (this.waiting.length >= config.MAX_WAITING) {
      return null;
    }
    this.waiting.push({ socket, userId });
    return true;
  }

  removeWaiting(socket) {
    const idx = this.waiting.findIndex(w => w.socket === socket);
    if (idx >= 0) {
      this.waiting.splice(idx, 1);
      return true;
    }
    return false;
  }

  pair(socket, userId) {
    if (this.waiting.length === 0) return null;

    const partner = this.waiting.shift();
    const roomId = generateRoomId();

    const room = {
      id: roomId,
      sockets: [socket, partner.socket],
      code: '',
      language: 'Python',
      createdAt: Date.now(),
      partnerLeft: false,
    };

    if (this.rooms.size >= config.MAX_ROOMS) {
      logger.warn('Max rooms reached, rejecting pair');
      return null;
    }

    this.rooms.set(roomId, room);
    logger.info('Paired users in room %s', roomId);

    return {
      roomId,
      partnerSocket: partner.socket,
      partnerId: partner.userId,
    };
  }

  getRoom(roomId) {
    return this.rooms.get(roomId);
  }

  deleteRoom(roomId) {
    this.rooms.delete(roomId);
  }

  scheduleRoomCleanup(roomId) {
    setTimeout(() => {
      const room = this.rooms.get(roomId);
      if (room && room.partnerLeft) {
        this.rooms.delete(roomId);
        logger.debug('Cleaned up room %s', roomId);
      }
    }, config.ROOM_TTL);
  }

  getStats() {
    return {
      rooms: this.rooms.size,
      waiting: this.waiting.length,
    };
  }
}

module.exports = RoomManager;
