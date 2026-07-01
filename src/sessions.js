'use strict';

class SessionManager {
  constructor() {
    this.sessions = new Map();
  }

  set(socket, data) {
    this.sessions.set(socket, data);
  }

  get(socket) {
    return this.sessions.get(socket);
  }

  delete(socket) {
    return this.sessions.delete(socket);
  }

  has(socket) {
    return this.sessions.has(socket);
  }

  get size() {
    return this.sessions.size;
  }
}

module.exports = SessionManager;
