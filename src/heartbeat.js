'use strict';

const config = require('./config');
const logger = require('./logger');

class HeartbeatManager {
  constructor() {
    this.intervals = new Map();
    this.timeouts = new Map();
  }

  start(socket) {
    const beat = () => {
      if (socket.readyState !== 1) return; // WebSocket.OPEN
      socket.ping();
      const timeout = setTimeout(() => {
        logger.debug('Heartbeat timeout, terminating socket');
        socket.terminate();
      }, config.HEARTBEAT_TIMEOUT);
      this.timeouts.set(socket, timeout);
    };

    const interval = setInterval(beat, config.HEARTBEAT_INTERVAL);
    this.intervals.set(socket, interval);

    socket.on('pong', () => {
      const timeout = this.timeouts.get(socket);
      if (timeout) {
        clearTimeout(timeout);
        this.timeouts.delete(socket);
      }
    });
  }

  stop(socket) {
    const interval = this.intervals.get(socket);
    if (interval) {
      clearInterval(interval);
      this.intervals.delete(socket);
    }
    const timeout = this.timeouts.get(socket);
    if (timeout) {
      clearTimeout(timeout);
      this.timeouts.delete(socket);
    }
  }
}

module.exports = HeartbeatManager;
